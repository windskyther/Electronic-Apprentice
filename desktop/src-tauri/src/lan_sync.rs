use serde::{Deserialize, Serialize};
use std::{
    collections::VecDeque,
    io::{Read, Write},
    net::{TcpListener, TcpStream, UdpSocket},
    sync::{
        atomic::{AtomicBool, Ordering},
        Arc, Mutex, OnceLock,
    },
    thread,
    time::{Duration, SystemTime, UNIX_EPOCH},
};
use tauri::{AppHandle, Emitter};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LanSyncStatus {
    pub running: bool,
    pub ip: String,
    pub port: u16,
    pub pin: String,
    pub device_name: String,
    pub queued_outgoing: usize,
}

struct LanSyncRuntime {
    running: Arc<AtomicBool>,
    ip: String,
    port: u16,
    pin: String,
    device_name: String,
    outgoing: Arc<Mutex<VecDeque<serde_json::Value>>>,
}

static STATE: OnceLock<Mutex<Option<LanSyncRuntime>>> = OnceLock::new();

fn state_lock() -> &'static Mutex<Option<LanSyncRuntime>> {
    STATE.get_or_init(|| Mutex::new(None))
}

fn detect_local_ipv4() -> String {
    if let Ok(sock) = UdpSocket::bind("0.0.0.0:0") {
        if sock.connect("8.8.8.8:80").is_ok() {
            if let Ok(addr) = sock.local_addr() {
                return addr.ip().to_string();
            }
        }
    }
    "127.0.0.1".to_string()
}

fn generate_pin() -> String {
    let nanos = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.subsec_nanos())
        .unwrap_or(4242);
    let code = 1000 + (nanos % 9000);
    format!("{code:04}")
}

fn device_hostname() -> String {
    std::env::var("COMPUTERNAME")
        .or_else(|_| std::env::var("HOSTNAME"))
        .unwrap_or_else(|_| "ge-fera PC".to_string())
}

fn write_http_response(
    stream: &mut TcpStream,
    status_line: &str,
    content_type: &str,
    body: &str,
) {
    let bytes = body.as_bytes();
    let header = format!(
        "HTTP/1.1 {status_line}\r\n\
         Content-Type: {content_type}\r\n\
         Content-Length: {}\r\n\
         Access-Control-Allow-Origin: *\r\n\
         Access-Control-Allow-Methods: GET, POST, OPTIONS\r\n\
         Access-Control-Allow-Headers: Content-Type, X-GeFera-Pin\r\n\
         Connection: close\r\n\r\n",
        bytes.len()
    );
    let _ = stream.write_all(header.as_bytes());
    let _ = stream.write_all(bytes);
    let _ = stream.flush();
}

fn read_http_request(stream: &mut TcpStream) -> Option<(String, String, Option<String>, String)> {
    let _ = stream.set_read_timeout(Some(Duration::from_secs(5)));
    let mut buf = Vec::with_capacity(4096);
    let mut temp = [0u8; 4096];
    let mut header_end: Option<usize> = None;
    let mut content_length: usize = 0;

    // Cap body at 8 MiB to comfortably support compressed board photos while staying safe
    const MAX_REQ_BYTES: usize = 8 * 1024 * 1024;

    while buf.len() < MAX_REQ_BYTES {
        match stream.read(&mut temp) {
            Ok(0) => break,
            Ok(n) => {
                buf.extend_from_slice(&temp[..n]);
                if header_end.is_none() {
                    if let Some(pos) = buf.windows(4).position(|w| w == b"\r\n\r\n") {
                        header_end = Some(pos + 4);
                        let hdr_str = String::from_utf8_lossy(&buf[..pos]);
                        for line in hdr_str.lines() {
                            if let Some((k, v)) = line.split_once(':') {
                                if k.trim().eq_ignore_ascii_case("content-length") {
                                    content_length = v.trim().parse::<usize>().unwrap_or(0);
                                }
                            }
                        }
                    }
                }
                if let Some(end) = header_end {
                    if buf.len() >= end + content_length {
                        break;
                    }
                }
            }
            Err(_) => break,
        }
    }

    let end = header_end?;
    let header_text = String::from_utf8_lossy(&buf[..end]).to_string();
    let mut lines = header_text.lines();
    let request_line = lines.next()?.trim();
    let mut parts = request_line.split_whitespace();
    let method = parts.next()?.to_uppercase();
    let raw_path = parts.next()?.to_string();
    let path = raw_path.split('?').next().unwrap_or(&raw_path).to_string();

    let mut pin_header: Option<String> = None;
    for line in lines {
        if let Some((k, v)) = line.split_once(':') {
            if k.trim().eq_ignore_ascii_case("x-gefera-pin") {
                pin_header = Some(v.trim().to_string());
            }
        }
    }

    let body_slice = &buf[end..buf.len().min(end + content_length)];
    let body = String::from_utf8_lossy(body_slice).to_string();
    Some((method, path, pin_header, body))
}

fn handle_client(
    mut stream: TcpStream,
    app: &AppHandle,
    pin: &str,
    ip: &str,
    port: u16,
    device_name: &str,
    outgoing: &Arc<Mutex<VecDeque<serde_json::Value>>>,
) {
    let Some((method, path, pin_header, body)) = read_http_request(&mut stream) else {
        return;
    };

    if method == "OPTIONS" {
        write_http_response(&mut stream, "204 No Content", "text/plain; charset=utf-8", "");
        return;
    }

    let auth_ok = pin_header.as_deref() == Some(pin);

    if method == "GET" && path == "/api/sync/info" {
        let resp = serde_json::json!({
            "deviceName": device_name,
            "ip": ip,
            "port": port,
            "version": "0.4.0",
            "authOk": auth_ok,
        });
        write_http_response(
            &mut stream,
            "200 OK",
            "application/json; charset=utf-8",
            &resp.to_string(),
        );
        return;
    }

    if !auth_ok {
        write_http_response(
            &mut stream,
            "401 Unauthorized",
            "application/json; charset=utf-8",
            r#"{"ok":false,"error":"invalid_pin"}"#,
        );
        return;
    }

    if method == "POST" && path == "/api/sync/push" {
        match serde_json::from_str::<serde_json::Value>(&body) {
            Ok(val) => {
                let _ = app.emit("gf-lan-incoming", val.to_string());
                write_http_response(
                    &mut stream,
                    "200 OK",
                    "application/json; charset=utf-8",
                    r#"{"ok":true}"#,
                );
            }
            Err(_) => {
                write_http_response(
                    &mut stream,
                    "400 Bad Request",
                    "application/json; charset=utf-8",
                    r#"{"ok":false,"error":"invalid_json"}"#,
                );
            }
        }
        return;
    }

    if method == "GET" && path == "/api/sync/pull" {
        let drained: Vec<serde_json::Value> = {
            if let Ok(mut q) = outgoing.lock() {
                q.drain(..).collect()
            } else {
                Vec::new()
            }
        };
        let resp = serde_json::json!({ "envelopes": drained });
        write_http_response(
            &mut stream,
            "200 OK",
            "application/json; charset=utf-8",
            &resp.to_string(),
        );
        return;
    }

    write_http_response(
        &mut stream,
        "404 Not Found",
        "application/json; charset=utf-8",
        r#"{"ok":false,"error":"not_found"}"#,
    );
}

pub fn start_server(app: AppHandle) -> Result<LanSyncStatus, String> {
    let mut guard = state_lock()
        .lock()
        .map_err(|_| "同步服务状态锁异常".to_string())?;

    if let Some(existing) = guard.as_ref() {
        if existing.running.load(Ordering::SeqCst) {
            let queued = existing.outgoing.lock().map(|q| q.len()).unwrap_or(0);
            return Ok(LanSyncStatus {
                running: true,
                ip: existing.ip.clone(),
                port: existing.port,
                pin: existing.pin.clone(),
                device_name: existing.device_name.clone(),
                queued_outgoing: queued,
            });
        }
    }

    let listener = TcpListener::bind("0.0.0.0:17890")
        .or_else(|_| TcpListener::bind("0.0.0.0:0"))
        .map_err(|e| format!("无法启动局域网协同服务: {e}"))?;
    let port = listener
        .local_addr()
        .map_err(|e| format!("无法读取监听端口: {e}"))?
        .port();
    let _ = listener.set_nonblocking(true);

    let ip = detect_local_ipv4();
    let pin = generate_pin();
    let device_name = device_hostname();
    let running = Arc::new(AtomicBool::new(true));
    let outgoing = Arc::new(Mutex::new(VecDeque::<serde_json::Value>::new()));

    let running_bg = Arc::clone(&running);
    let outgoing_bg = Arc::clone(&outgoing);
    let pin_bg = pin.clone();
    let ip_bg = ip.clone();
    let name_bg = device_name.clone();

    thread::spawn(move || {
        while running_bg.load(Ordering::SeqCst) {
            match listener.accept() {
                Ok((stream, _addr)) => {
                    let _ = stream.set_nonblocking(false);
                    handle_client(
                        stream,
                        &app,
                        &pin_bg,
                        &ip_bg,
                        port,
                        &name_bg,
                        &outgoing_bg,
                    );
                }
                Err(ref e) if e.kind() == std::io::ErrorKind::WouldBlock => {
                    thread::sleep(Duration::from_millis(60));
                }
                Err(_) => {
                    thread::sleep(Duration::from_millis(120));
                }
            }
        }
    });

    *guard = Some(LanSyncRuntime {
        running,
        ip: ip.clone(),
        port,
        pin: pin.clone(),
        device_name: device_name.clone(),
        outgoing,
    });

    Ok(LanSyncStatus {
        running: true,
        ip,
        port,
        pin,
        device_name,
        queued_outgoing: 0,
    })
}

pub fn stop_server() -> Result<(), String> {
    let mut guard = state_lock()
        .lock()
        .map_err(|_| "同步服务状态锁异常".to_string())?;
    if let Some(rt) = guard.take() {
        rt.running.store(false, Ordering::SeqCst);
    }
    Ok(())
}

pub fn current_status() -> LanSyncStatus {
    if let Ok(guard) = state_lock().lock() {
        if let Some(rt) = guard.as_ref() {
            if rt.running.load(Ordering::SeqCst) {
                let queued = rt.outgoing.lock().map(|q| q.len()).unwrap_or(0);
                return LanSyncStatus {
                    running: true,
                    ip: rt.ip.clone(),
                    port: rt.port,
                    pin: rt.pin.clone(),
                    device_name: rt.device_name.clone(),
                    queued_outgoing: queued,
                };
            }
        }
    }
    LanSyncStatus {
        running: false,
        ip: detect_local_ipv4(),
        port: 17890,
        pin: String::new(),
        device_name: device_hostname(),
        queued_outgoing: 0,
    }
}

pub fn publish_outgoing(payload_json: String) -> Result<usize, String> {
    let parsed: serde_json::Value =
        serde_json::from_str(&payload_json).map_err(|e| format!("无效的同步数据包: {e}"))?;
    let guard = state_lock()
        .lock()
        .map_err(|_| "同步服务状态锁异常".to_string())?;
    let rt = guard
        .as_ref()
        .ok_or_else(|| "请先开启本机局域网协同服务".to_string())?;
    let mut q = rt
        .outgoing
        .lock()
        .map_err(|_| "发送队列锁异常".to_string())?;
    q.push_back(parsed);
    while q.len() > 30 {
        q.pop_front();
    }
    Ok(q.len())
}
