#!/bin/bash
# Cài trợ lý số liệu Nonelab (macOS, Linux). Chạy: bash cai-dat.sh
set -euo pipefail
BO="$(cd "$(dirname "$0")" && pwd)"
BIN="${TRO_LY_BIN:-$HOME/.local/bin}"

co() { command -v "$1" >/dev/null 2>&1; }
co claude || co codex || { echo "Cần cài Claude Code (https://code.claude.com/docs) hoặc Codex trước, rồi chạy lại file này."; exit 1; }

LINK="${1:-}"
[ -n "$LINK" ] || read -r -p "Dán link riêng của bạn rồi Enter: " LINK
LINK="$(printf '%s' "$LINK" | tr -d '[:space:]')"; LINK="${LINK%/}"; LINK="${LINK%/mcp}/mcp"
[[ "$LINK" =~ ^(https://[A-Za-z0-9.-]+|http://127\.0\.0\.1:[0-9]+)/m/[A-Za-z0-9_-]{22}/mcp$ ]] || { echo "Link không đúng dạng. Chép lại nguyên dòng link được gửi."; exit 1; }

MA="$(curl -sS -m 20 -o /dev/null -w '%{http_code}' "$LINK" || true)"
case "$MA" in
  401) echo "Link đúng." ;;
  404) echo "Link sai hoặc đã bị khoá. Xin lại link."; exit 1 ;;
  *) echo "Chưa nối được máy chủ (mã $MA). Kiểm tra mạng rồi chạy lại."; exit 1 ;;
esac

cd "$BO"; mkdir -p ket-qua "$BIN"
if co claude; then
  claude mcp remove --scope local tro-ly >/dev/null 2>&1 || true
  claude mcp add --transport http --scope local tro-ly "$LINK" >/dev/null && echo "Claude Code: đã thêm kết nối."
fi
if co codex; then
  codex mcp remove tro-ly >/dev/null 2>&1 || true
  # Codex có thể mở luôn trang đăng nhập ở bước này.
  codex mcp add tro-ly --url "$LINK" && echo "Codex: đã thêm kết nối."
  # Codex mặc định bỏ cuộc sau 60 giây; câu tra nặng có thể lâu hơn.
  CFG="${CODEX_HOME:-$HOME/.codex}/config.toml"
  if [ -f "$CFG" ] && ! grep -A6 '^\[mcp_servers\.tro-ly\]' "$CFG" | grep -q tool_timeout_sec; then
    perl -0pi -e 's/(\[mcp_servers\.tro-ly\]\n)/$1tool_timeout_sec = 120\n/' "$CFG"
  fi
fi

cat > "$BIN/tro-ly" <<L
#!/bin/bash
# tro-ly | tro-ly codex | tro-ly dang-nhap [codex] | tro-ly cap-nhat
cd "$BO" || exit 1
case "\${1:-}" in
  dang-nhap) shift; if [ "\${1:-}" = codex ]; then exec codex mcp login tro-ly; fi; exec claude mcp login tro-ly "\$@" ;;
  cap-nhat)  exec git pull --ff-only ;;
  codex)     shift; exec codex "\$@" ;;
  *)         exec claude "\$@" ;;
esac
L
chmod +x "$BIN/tro-ly"
case ":$PATH:" in *":$BIN:"*) ;; *) echo "Thêm dòng này vào ~/.zshrc rồi mở lại Terminal: export PATH=\"\$HOME/.local/bin:\$PATH\"" ;; esac
echo "Bước cuối: gõ  tro-ly dang-nhap  , nhập mật khẩu riêng trên trình duyệt. Sau đó gõ  tro-ly  để bắt đầu."
