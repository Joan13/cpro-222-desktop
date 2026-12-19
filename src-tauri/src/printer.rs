use serde::{Deserialize, Serialize};
use std::io::Write;
use std::net::{SocketAddr, TcpStream, ToSocketAddrs};
use std::process::{Command, Stdio};
use std::time::Duration;

#[derive(Debug, Deserialize)]
pub struct EscPosReceiptLine {
    pub name: String,
    pub qty_price: String,
    pub total: String,
}

#[derive(Debug, Deserialize)]
pub struct EscPosKeyValue {
    pub label: String,
    pub value: String,
}

#[derive(Debug, Deserialize)]
pub struct EscPosPrintRequest {
    /// "network" or "system"
    pub mode: String,
    /// Host/IP for network printers (e.g. "192.168.1.100")
    pub host: Option<String>,
    /// TCP port for network printers (default 9100)
    pub port: Option<u16>,
    /// OS printer queue name for "system" mode
    pub printer_name: Option<String>,
    /// 58 or 80 (mm)
    pub paper_width_mm: Option<u8>,
    pub open_drawer: Option<bool>,
    pub title: String,
    pub subtitle: Option<String>,
    pub receipt_number: String,
    pub date_str: String,
    pub buyer_name: Option<String>,
    pub buyer_phone: Option<String>,
    pub payment_method: String,
    pub lines: Vec<EscPosReceiptLine>,
    pub totals: Vec<EscPosKeyValue>,
    pub footer: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct CashDrawerRequest {
    pub mode: String,
    pub host: Option<String>,
    pub port: Option<u16>,
    pub printer_name: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct PrinterListResult {
    pub printers: Vec<String>,
}

/// Sanitize text to printable ASCII/Latin-1 bytes for thermal ESC/POS printers
fn sanitize_escpos_text(input: &str) -> Vec<u8> {
    let mut out = Vec::with_capacity(input.len());
    for ch in input.chars() {
        let mapped = match ch {
            'é' | 'è' | 'ê' | 'ë' => 'e',
            'É' | 'È' | 'Ê' | 'Ë' => 'E',
            'à' | 'â' | 'ä' => 'a',
            'À' | 'Â' | 'Ä' => 'A',
            'î' | 'ï' => 'i',
            'Î' | 'Ï' => 'I',
            'ô' | 'ö' => 'o',
            'Ô' | 'Ö' => 'O',
            'ù' | 'û' | 'ü' => 'u',
            'Ù' | 'Û' | 'Ü' => 'U',
            'ç' => 'c',
            'Ç' => 'C',
            'œ' => 'o',
            'Œ' => 'O',
            '·' => '-',
            '—' | '–' => '-',
            c if c.is_ascii() => c,
            _ => '?',
        };
        out.push(mapped as u8);
    }
    out
}

fn format_two_col(left: &str, right: &str, width: usize) -> String {
    let r_len = right.chars().count();
    let max_left = width.saturating_sub(r_len + 1);
    let truncated_left: String = left.chars().take(max_left).collect();
    let l_len = truncated_left.chars().count();
    let spaces = width.saturating_sub(l_len + r_len).max(1);
    format!("{}{}{}", truncated_left, " ".repeat(spaces), right)
}

fn build_escpos_payload(req: &EscPosPrintRequest) -> Vec<u8> {
    let cols: usize = if req.paper_width_mm.unwrap_or(80) <= 58 {
        32
    } else {
        48
    };
    let divider = "-".repeat(cols);

    let mut buf: Vec<u8> = Vec::with_capacity(1024);

    // ESC @ (Initialize printer)
    buf.extend_from_slice(&[0x1B, 0x40]);

    // Center align + Double size + Bold for Title
    buf.extend_from_slice(&[0x1B, 0x61, 0x01]); // Center
    buf.extend_from_slice(&[0x1B, 0x45, 0x01]); // Bold ON
    buf.extend_from_slice(&[0x1D, 0x21, 0x11]); // Double width & height
    buf.extend_from_slice(&sanitize_escpos_text(&req.title));
    buf.push(b'\n');

    // Normal size
    buf.extend_from_slice(&[0x1D, 0x21, 0x00]);
    buf.extend_from_slice(&[0x1B, 0x45, 0x00]); // Bold OFF

    if let Some(sub) = &req.subtitle {
        if !sub.trim().is_empty() {
            buf.extend_from_slice(&sanitize_escpos_text(sub));
            buf.push(b'\n');
        }
    }

    if !req.receipt_number.trim().is_empty() {
        buf.extend_from_slice(&[0x1B, 0x45, 0x01]);
        buf.extend_from_slice(&sanitize_escpos_text(&req.receipt_number));
        buf.extend_from_slice(&[0x1B, 0x45, 0x00]);
        buf.push(b'\n');
    }

    if !req.date_str.trim().is_empty() {
        buf.extend_from_slice(&sanitize_escpos_text(&req.date_str));
        buf.push(b'\n');
    }

    // Left align for body
    buf.extend_from_slice(&[0x1B, 0x61, 0x00]);
    buf.extend_from_slice(divider.as_bytes());
    buf.push(b'\n');

    // Buyer details (bold name)
    if let Some(buyer) = &req.buyer_name {
        if !buyer.trim().is_empty() {
            buf.extend_from_slice(&[0x1B, 0x45, 0x01]);
            buf.extend_from_slice(&sanitize_escpos_text(buyer));
            buf.extend_from_slice(&[0x1B, 0x45, 0x00]);
            buf.push(b'\n');
        }
    }
    if let Some(phone) = &req.buyer_phone {
        if !phone.trim().is_empty() {
            buf.extend_from_slice(&sanitize_escpos_text(phone));
            buf.push(b'\n');
        }
    }

    // Item lines
    for line in &req.lines {
        buf.extend_from_slice(&[0x1B, 0x45, 0x01]);
        buf.extend_from_slice(&sanitize_escpos_text(&line.name));
        buf.extend_from_slice(&[0x1B, 0x45, 0x00]);
        buf.push(b'\n');

        let detail = format_two_col(&line.qty_price, &line.total, cols);
        buf.extend_from_slice(&sanitize_escpos_text(&detail));
        buf.push(b'\n');
    }

    buf.extend_from_slice(divider.as_bytes());
    buf.push(b'\n');

    // Totals
    for kv in &req.totals {
        buf.extend_from_slice(&[0x1B, 0x45, 0x01]);
        let row = format_two_col(&kv.label, &kv.value, cols);
        buf.extend_from_slice(&sanitize_escpos_text(&row));
        buf.extend_from_slice(&[0x1B, 0x45, 0x00]);
        buf.push(b'\n');
    }

    if !req.payment_method.trim().is_empty() {
        buf.extend_from_slice(&sanitize_escpos_text(&req.payment_method));
        buf.push(b'\n');
    }

    buf.extend_from_slice(divider.as_bytes());
    buf.push(b'\n');

    // Footer centered
    if let Some(footer) = &req.footer {
        if !footer.trim().is_empty() {
            buf.extend_from_slice(&[0x1B, 0x61, 0x01]);
            buf.extend_from_slice(&sanitize_escpos_text(footer));
            buf.push(b'\n');
        }
    }

    // Feed 4 lines
    buf.extend_from_slice(b"\n\n\n\n");

    // Partial cut: GS V 66 0
    buf.extend_from_slice(&[0x1D, 0x56, 0x42, 0x00]);

    // Optional cash drawer kick: ESC p 0 25 250
    if req.open_drawer.unwrap_or(false) {
        buf.extend_from_slice(&[0x1B, 0x70, 0x00, 0x19, 0xFA]);
    }

    buf
}

fn send_raw_bytes(
    mode: &str,
    host: Option<&str>,
    port: Option<u16>,
    printer_name: Option<&str>,
    payload: &[u8],
) -> Result<String, String> {
    if mode == "network" {
        let target_host = host
            .map(str::trim)
            .filter(|h| !h.is_empty())
            .ok_or_else(|| "Missing network printer IP/host".to_string())?;
        let target_port = port.unwrap_or(9100);
        let addr_str = format!("{}:{}", target_host, target_port);
        let addr: SocketAddr = addr_str
            .to_socket_addrs()
            .map_err(|e| format!("Invalid printer address {}: {}", addr_str, e))?
            .next()
            .ok_or_else(|| format!("Could not resolve printer address {}", addr_str))?;

        let mut stream = TcpStream::connect_timeout(&addr, Duration::from_secs(4))
            .map_err(|e| format!("Connection to {} failed: {}", addr_str, e))?;
        let _ = stream.set_write_timeout(Some(Duration::from_secs(4)));
        stream
            .write_all(payload)
            .map_err(|e| format!("Failed writing to printer: {}", e))?;
        let _ = stream.flush();
        return Ok(format!("Sent {} bytes to {}", payload.len(), addr_str));
    }

    // System printer queue mode (CUPS `lp -o raw` on macOS/Linux)
    #[cfg(not(target_os = "windows"))]
    {
        let mut cmd = Command::new("lp");
        if let Some(name) = printer_name.map(str::trim).filter(|n| !n.is_empty()) {
            cmd.arg("-d").arg(name);
        }
        cmd.arg("-o").arg("raw");
        cmd.stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::piped());

        let mut child = cmd
            .spawn()
            .map_err(|e| format!("Failed to invoke system printer (lp): {}", e))?;
        if let Some(mut stdin) = child.stdin.take() {
            stdin
                .write_all(payload)
                .map_err(|e| format!("Failed piping ESC/POS bytes to lp: {}", e))?;
        }
        let output = child
            .wait_with_output()
            .map_err(|e| format!("Failed waiting for lp: {}", e))?;
        if !output.status.success() {
            let err = String::from_utf8_lossy(&output.stderr);
            return Err(format!("Printer error: {}", err.trim()));
        }
        Ok(format!(
            "Printed {} bytes via system printer",
            payload.len()
        ))
    }

    #[cfg(target_os = "windows")]
    {
        let _ = (printer_name, payload);
        Err("System raw queue printing on Windows requires a Network TCP/IP (port 9100) printer or HTML print.".to_string())
    }
}

#[tauri::command]
pub fn list_system_printers() -> PrinterListResult {
    let mut printers = Vec::new();

    #[cfg(not(target_os = "windows"))]
    {
        if let Ok(output) = Command::new("lpstat").arg("-p").output() {
            let stdout = String::from_utf8_lossy(&output.stdout);
            for line in stdout.lines() {
                // Format: "printer <name> is idle..."
                let parts: Vec<&str> = line.split_whitespace().collect();
                if parts.len() >= 2 && parts[0].eq_ignore_ascii_case("printer") {
                    printers.push(parts[1].to_string());
                }
            }
        }
    }

    #[cfg(target_os = "windows")]
    {
        if let Ok(output) = Command::new("powershell")
            .args([
                "-NoProfile",
                "-Command",
                "Get-Printer | Select-Object -ExpandProperty Name",
            ])
            .output()
        {
            let stdout = String::from_utf8_lossy(&output.stdout);
            for line in stdout.lines() {
                let trimmed = line.trim();
                if !trimmed.is_empty() {
                    printers.push(trimmed.to_string());
                }
            }
        }
    }

    PrinterListResult { printers }
}

#[tauri::command]
pub fn print_escpos_receipt(request: EscPosPrintRequest) -> Result<String, String> {
    let payload = build_escpos_payload(&request);
    send_raw_bytes(
        &request.mode,
        request.host.as_deref(),
        request.port,
        request.printer_name.as_deref(),
        &payload,
    )
}

#[tauri::command]
pub fn open_cash_drawer(request: CashDrawerRequest) -> Result<String, String> {
    // Standard ESC/POS drawer kick: ESC p 0 25 250
    let payload: [u8; 5] = [0x1B, 0x70, 0x00, 0x19, 0xFA];
    send_raw_bytes(
        &request.mode,
        request.host.as_deref(),
        request.port,
        request.printer_name.as_deref(),
        &payload,
    )
}

/// Triggers the native OS Print Dialog (NSPrintOperation on macOS, Print Dialog on Windows/Linux)
/// directly from Tauri's WebviewWindow so printing always works inside WKWebView / WebView2.
#[tauri::command]
pub fn print_current_webview(window: tauri::WebviewWindow) -> Result<(), String> {
    window.print().map_err(|e| format!("Native print failed: {}", e))
}
