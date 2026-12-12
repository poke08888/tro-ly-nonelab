// Kho của cổng: người dùng, thẻ đăng nhập, tri thức, trí nhớ riêng, đề xuất, vết.
// Không phụ thuộc gói ngoài: dùng node:sqlite (Node >= 22.13).
import crypto from 'node:crypto'
import { promisify } from 'node:util'
import { DatabaseSync } from 'node:sqlite'

const scrypt = promisify(crypto.scrypt)
const SCRYPT = { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }

export const bam = (s) => crypto.createHash('sha256').update(s).digest('hex')
export const ngauNhien = (n = 32) => crypto.randomBytes(n).toString('base64url')

/** Mật khẩu sinh sẵn: 5 nhóm 5 ký tự, bỏ ký tự dễ nhầm. Khoảng 124 bit. */
export function sinhMatKhau() {
  const bang = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789'
  return Array.from({ length: 5 }, () => Array.from({ length: 5 }, () => bang[crypto.randomInt(bang.length)]).join('')).join('-')
}

export async function bamMatKhau(mk) {
  const muoi = crypto.randomBytes(16)
  return `${muoi.toString('hex')}:${(await scrypt(mk, muoi, 32, SCRYPT)).toString('hex')}`
}
export async function dungMatKhau(mk, luu) {
  const [muoi, h] = String(luu).split(':')
  const thu = await scrypt(String(mk), Buffer.from(muoi, 'hex'), 32, SCRYPT)
  return crypto.timingSafeEqual(thu, Buffer.from(h, 'hex'))
}

function khoaChu(hex) {
  if (!/^[0-9a-f]{64}$/i.test(hex ?? '')) throw new Error('Thiếu KHOA_CHU: cần 64 ký tự hex (openssl rand -hex 32)')
  return Buffer.from(hex, 'hex')
}
export function maHoa(chu, hex) {
  const iv = crypto.randomBytes(12)
  const c = crypto.createCipheriv('aes-256-gcm', khoaChu(hex), iv)
  const than = Buffer.concat([c.update(chu, 'utf8'), c.final()])
  return Buffer.concat([iv, c.getAuthTag(), than]).toString('base64')
}
export function giaiMa(goi, hex) {
  const b = Buffer.from(goi, 'base64')
  const d = crypto.createDecipheriv('aes-256-gcm', khoaChu(hex), b.subarray(0, 12))
  d.setAuthTag(b.subarray(12, 28))
  return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8')
}

/** Bỏ dấu tiếng Việt, kể cả đ, để "khoá nền" và "khoa nen" tìm ra nhau. */
export const boDau = (s) => String(s).normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase()

const LUOC_DO = `
PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;
CREATE TABLE IF NOT EXISTS nguoi(
  id INTEGER PRIMARY KEY, ten TEXT NOT NULL UNIQUE, duong_dan TEXT NOT NULL UNIQUE, mat_khau TEXT NOT NULL,
  cap TEXT NOT NULL CHECK(cap IN ('lanh_dao','nhan_vien')), khoa_goc TEXT NOT NULL,
  mo INTEGER NOT NULL DEFAULT 1, tao_luc INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS khach(id TEXT PRIMARY KEY, ten TEXT NOT NULL, chuyen_ve TEXT NOT NULL, tao_luc INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS ma(
  bam TEXT PRIMARY KEY, nguoi INTEGER NOT NULL REFERENCES nguoi(id), khach TEXT NOT NULL, chuyen_ve TEXT NOT NULL,
  thach TEXT NOT NULL, het_han INTEGER NOT NULL, ho TEXT);
CREATE TABLE IF NOT EXISTS the(
  bam TEXT PRIMARY KEY, loai TEXT NOT NULL CHECK(loai IN ('vao','lam_moi')), ho TEXT NOT NULL,
  nguoi INTEGER NOT NULL REFERENCES nguoi(id), khach TEXT NOT NULL, het_han INTEGER NOT NULL, xoay_luc INTEGER);
CREATE INDEX IF NOT EXISTS the_ho ON the(ho);
CREATE TABLE IF NOT EXISTS tri_thuc(
  id INTEGER PRIMARY KEY, loai TEXT NOT NULL CHECK(loai IN ('luat','mau_sql','tai_lieu','lich_su')),
  tieu_de TEXT NOT NULL, noi_dung TEXT NOT NULL, pham_vi TEXT NOT NULL CHECK(pham_vi IN ('cong_ty','lanh_dao')),
  nguon TEXT NOT NULL, ngay TEXT, thay_boi INTEGER REFERENCES tri_thuc(id), tao_luc INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS tri_thuc_nguon ON tri_thuc(nguon);
CREATE VIRTUAL TABLE IF NOT EXISTS tri_thuc_tim USING fts5(tieu_de, noi_dung, tokenize='unicode61');
CREATE TABLE IF NOT EXISTS nho(
  id INTEGER PRIMARY KEY, nguoi INTEGER NOT NULL REFERENCES nguoi(id), noi_dung TEXT NOT NULL,
  thay_cho INTEGER, dang_dung INTEGER NOT NULL DEFAULT 1, tao_luc INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS de_xuat(
  id INTEGER PRIMARY KEY, nguoi INTEGER NOT NULL REFERENCES nguoi(id), noi_dung TEXT NOT NULL, boi_canh TEXT,
  trang_thai TEXT NOT NULL DEFAULT 'cho' CHECK(trang_thai IN ('cho','duyet','tu_choi')), tri_thuc INTEGER,
  tao_luc INTEGER NOT NULL, xu_ly_luc INTEGER);
CREATE TABLE IF NOT EXISTS vet(
  id INTEGER PRIMARY KEY, nguoi INTEGER, luc INTEGER NOT NULL, viec TEXT NOT NULL, tham_so TEXT, ms INTEGER, loi INTEGER NOT NULL DEFAULT 0);
CREATE INDEX IF NOT EXISTS vet_nguoi ON vet(nguoi, luc);
`

export function moKho(duong, { khoaChu: hex, gio = Date.now } = {}) {
  khoaChu(hex)
  const db = new DatabaseSync(duong)
  db.exec(LUOC_DO)
  const st = new Map()
  const q = (sql) => { let s = st.get(sql); if (!s) st.set(sql, (s = db.prepare(sql))); return s }
  const trongGiaoDich = (fn) => { db.exec('BEGIN IMMEDIATE'); try { const r = fn(); db.exec('COMMIT'); return r } catch (e) { db.exec('ROLLBACK'); throw e } }
  const thayDuoc = (n) => (n.cap === 'lanh_dao' ? `('cong_ty','lanh_dao')` : `('cong_ty')`)

  return {
    db, gio,
    // ---- người
    async themNguoi({ ten, cap = 'lanh_dao', khoaGoc }) {
      const matKhau = sinhMatKhau()
      const duongDan = ngauNhien(16)
      const r = q('INSERT INTO nguoi(ten,duong_dan,mat_khau,cap,khoa_goc,tao_luc) VALUES(?,?,?,?,?,?)')
        .run(ten, duongDan, await bamMatKhau(matKhau), cap, maHoa(khoaGoc, hex), gio())
      return { id: Number(r.lastInsertRowid), duongDan, matKhau }
    },
    nguoiTheoDuong: (d) => q('SELECT * FROM nguoi WHERE duong_dan=? AND mo=1').get(String(d)),
    nguoiTheoTen: (t) => q('SELECT * FROM nguoi WHERE ten=?').get(String(t)),
    dsNguoi: () => q('SELECT id,ten,cap,mo,duong_dan,tao_luc,(SELECT MAX(luc) FROM vet WHERE nguoi=nguoi.id) AS dung_cuoi FROM nguoi ORDER BY id').all(),
    khoaGocCua: (n) => giaiMa(n.khoa_goc, hex),
    async doiMatKhau(id) {
      const matKhau = sinhMatKhau(); const h = await bamMatKhau(matKhau)
      trongGiaoDich(() => { q('UPDATE nguoi SET mat_khau=? WHERE id=?').run(h, id); q('DELETE FROM the WHERE nguoi=?').run(id); q('DELETE FROM ma WHERE nguoi=?').run(id) })
      return matKhau
    },
    datMo(id, mo) { trongGiaoDich(() => { q('UPDATE nguoi SET mo=? WHERE id=?').run(mo ? 1 : 0, id); if (!mo) { q('DELETE FROM the WHERE nguoi=?').run(id); q('DELETE FROM ma WHERE nguoi=?').run(id) } }) },
    doiDuongDan(id) { const d = ngauNhien(16); trongGiaoDich(() => { q('UPDATE nguoi SET duong_dan=? WHERE id=?').run(d, id); q('DELETE FROM the WHERE nguoi=?').run(id) }); return d },

    // ---- ứng dụng kết nối (OAuth client)
    themKhach(ten, chuyenVe) { const id = `k_${ngauNhien(16)}`; q('INSERT INTO khach VALUES(?,?,?,?)').run(id, ten, JSON.stringify(chuyenVe), gio()); return id },
    khach(id) { const k = q('SELECT * FROM khach WHERE id=?').get(String(id)); return k && { id: k.id, ten: k.ten, chuyenVe: JSON.parse(k.chuyen_ve) } },

    // ---- mã và thẻ: chỉ lưu băm
    taoMa({ nguoi, khach, chuyenVe, thach }) {
      const m = ngauNhien(); q('INSERT INTO ma(bam,nguoi,khach,chuyen_ve,thach,het_han) VALUES(?,?,?,?,?,?)').run(bam(m), nguoi, khach, chuyenVe, thach, gio() + 120_000); return m
    },
    /** Dùng mã một lần. Mã bị dùng lại thì thu hồi luôn bộ thẻ đã cấp từ mã đó. */
    dungMa(m) {
      return trongGiaoDich(() => {
        const r = q('SELECT * FROM ma WHERE bam=?').get(bam(String(m)))
        if (!r) return null
        if (r.ho) { q('DELETE FROM the WHERE ho=?').run(r.ho); return null }
        const ho = ngauNhien(12)
        q('UPDATE ma SET ho=? WHERE bam=?').run(ho, r.bam)
        return r.het_han < gio() ? null : { ...r, ho }
      })
    },
    capThe({ ho, nguoi, khach }) {
      const vao = ngauNhien(), lamMoi = ngauNhien(), t = gio()
      const i = q('INSERT INTO the(bam,loai,ho,nguoi,khach,het_han) VALUES(?,?,?,?,?,?)')
      i.run(bam(vao), 'vao', ho, nguoi, khach, t + 3600_000)
      i.run(bam(lamMoi), 'lam_moi', ho, nguoi, khach, t + 30 * 86400_000)
      return { vao, lamMoi, hetSau: 3600 }
    },
    /** Xoay thẻ làm mới. Dùng lại thẻ cũ quá 60 giây = nghi lộ: thu hồi cả bộ. */
    xoayThe(lm, { nguoi, khach }) {
      return trongGiaoDich(() => {
        const r = q("SELECT * FROM the WHERE bam=? AND loai='lam_moi'").get(bam(String(lm)))
        if (!r || r.nguoi !== nguoi || r.khach !== khach || r.het_han < gio()) return null
        if (r.xoay_luc && gio() - r.xoay_luc > 60_000) { q('DELETE FROM the WHERE ho=?').run(r.ho); return null }
        if (!r.xoay_luc) q('UPDATE the SET xoay_luc=? WHERE bam=?').run(gio(), r.bam)
        return this.capThe(r)
      })
    },
    theVao(t, nguoi) { const r = q("SELECT * FROM the WHERE bam=? AND loai='vao'").get(bam(String(t))); return r && r.nguoi === nguoi && r.het_han > gio() ? r : null },
    thuHoi(t, nguoi) { const r = q('SELECT ho FROM the WHERE bam=? AND nguoi=?').get(bam(String(t)), nguoi); if (r) q('DELETE FROM the WHERE ho=?').run(r.ho) },

    // ---- tri thức chung
    themTriThuc({ loai, tieuDe, noiDung, phamVi, nguon, ngay = null }) {
      const id = Number(q('INSERT INTO tri_thuc(loai,tieu_de,noi_dung,pham_vi,nguon,ngay,tao_luc) VALUES(?,?,?,?,?,?,?)').run(loai, tieuDe, noiDung, phamVi, nguon, ngay, gio()).lastInsertRowid)
      q('INSERT INTO tri_thuc_tim(rowid,tieu_de,noi_dung) VALUES(?,?,?)').run(id, boDau(tieuDe), boDau(noiDung))
      return id
    },
    /** Nạp lại một nguồn: thay toàn bộ đoạn cũ của nguồn đó trong một giao dịch. */
    napNguon(nguon, doan) {
      return trongGiaoDich(() => {
        for (const { id } of q('SELECT id FROM tri_thuc WHERE nguon=?').all(nguon)) {
          q('UPDATE tri_thuc SET thay_boi=NULL WHERE thay_boi=?').run(id)
          q('DELETE FROM tri_thuc_tim WHERE rowid=?').run(id); q('DELETE FROM tri_thuc WHERE id=?').run(id)
        }
        return doan.map((d) => this.themTriThuc({ ...d, nguon }))
      })
    },
    thayTriThuc(cu, moi) { q('UPDATE tri_thuc SET thay_boi=? WHERE id=?').run(moi, cu) },
    luatHieuLuc: (n) => db.prepare(`SELECT id,tieu_de,noi_dung,ngay FROM tri_thuc WHERE loai='luat' AND thay_boi IS NULL AND pham_vi IN ${thayDuoc(n)} ORDER BY id`).all(),
    timTriThuc(n, cau, { loai, so = 8 } = {}) {
      const tu = [...new Set(boDau(cau).match(/[\p{L}\p{N}]+/gu) ?? [])].slice(0, 12)
      if (!tu.length) return []
      const lay = (noi) => db.prepare(`SELECT t.id,t.loai,t.tieu_de,t.ngay,t.nguon,t.thay_boi,substr(t.noi_dung,1,320) AS trich
        FROM tri_thuc_tim f JOIN tri_thuc t ON t.id=f.rowid
        WHERE tri_thuc_tim MATCH ? AND t.pham_vi IN ${thayDuoc(n)} ${loai ? 'AND t.loai=?' : ''}
        ORDER BY (t.thay_boi IS NOT NULL), CASE t.loai WHEN 'luat' THEN 0 WHEN 'mau_sql' THEN 1 ELSE 2 END, bm25(tri_thuc_tim,3.0,1.0), t.ngay DESC LIMIT ?`)
        .all(...[tu.map((x) => `"${x}"`).join(noi), ...(loai ? [loai] : []), so])
      // Khớp đủ mọi từ lên trước, còn chỗ thì thêm mục khớp một phần.
      const du = lay(' ')
      return du.length >= so ? du : [...du, ...lay(' OR ').filter((x) => !du.some((y) => y.id === x.id))].slice(0, so)
    },
    docTriThuc: (n, id) => db.prepare(`SELECT * FROM tri_thuc WHERE id=? AND pham_vi IN ${thayDuoc(n)}`).get(Number(id)),

    // ---- trí nhớ riêng
    nhoCua: (id) => q('SELECT id,noi_dung,tao_luc FROM nho WHERE nguoi=? AND dang_dung=1 ORDER BY id DESC').all(id),
    ghiNho(nguoi, noiDung, thayCho) {
      return trongGiaoDich(() => {
        if (thayCho != null) {
          const r = q('UPDATE nho SET dang_dung=0 WHERE id=? AND nguoi=? AND dang_dung=1').run(Number(thayCho), nguoi)
          if (!r.changes) throw new Error(`Không có điều nhớ #${thayCho} đang dùng của bạn`)
        }
        return noiDung ? Number(q('INSERT INTO nho(nguoi,noi_dung,thay_cho,tao_luc) VALUES(?,?,?,?)').run(nguoi, noiDung, thayCho ?? null, gio()).lastInsertRowid) : null
      })
    },
    deXuat: (nguoi, noiDung, boiCanh) => Number(q('INSERT INTO de_xuat(nguoi,noi_dung,boi_canh,tao_luc) VALUES(?,?,?,?)').run(nguoi, noiDung, boiCanh ?? null, gio()).lastInsertRowid),
    dsDeXuat: (tt = 'cho') => q('SELECT d.*,n.ten FROM de_xuat d JOIN nguoi n ON n.id=d.nguoi WHERE d.trang_thai=? ORDER BY d.id').all(tt),
    xuLyDeXuat(id, duyet, { tieuDe, phamVi = 'lanh_dao', thay } = {}) {
      return trongGiaoDich(() => {
        const d = q("SELECT * FROM de_xuat WHERE id=? AND trang_thai='cho'").get(Number(id))
        if (!d) throw new Error(`Không có đề xuất #${id} đang chờ`)
        let tt = null
        if (duyet) {
          tt = this.themTriThuc({ loai: 'luat', tieuDe: tieuDe ?? d.noi_dung.slice(0, 80), noiDung: d.noi_dung, phamVi, nguon: `de-xuat:${id}`, ngay: new Date(gio() + 7 * 3600_000).toISOString().slice(0, 10) })
          if (thay != null) this.thayTriThuc(Number(thay), tt)
        }
        q('UPDATE de_xuat SET trang_thai=?,tri_thuc=?,xu_ly_luc=? WHERE id=?').run(duyet ? 'duyet' : 'tu_choi', tt, gio(), Number(id))
        return tt
      })
    },

    // ---- vết
    ghiVet: ({ nguoi = null, viec, thamSo, ms = null, loi = false }) => Number(q('INSERT INTO vet(nguoi,luc,viec,tham_so,ms,loi) VALUES(?,?,?,?,?,?)').run(nguoi, gio(), viec, thamSo === undefined ? null : JSON.stringify(thamSo).slice(0, 8000), ms, loi ? 1 : 0).lastInsertRowid),
    suaVet: (id, ms, loi) => q('UPDATE vet SET ms=?,loi=? WHERE id=?').run(ms, loi ? 1 : 0, id),
    dsVet: (nguoi, so = 50) => q('SELECT * FROM vet WHERE nguoi=? ORDER BY id DESC LIMIT ?').all(nguoi, so),
    motVet: (id) => q('SELECT v.*,n.ten FROM vet v LEFT JOIN nguoi n ON n.id=v.nguoi WHERE v.id=?').get(Number(id)),
    demVet: (nguoi, tu) => q("SELECT COUNT(*) AS n FROM vet WHERE nguoi=? AND luc>? AND viec LIKE 'tool:%'").get(nguoi, tu).n,
    /** Dọn thẻ hết hạn và vết quá 90 ngày. */
    don() {
      const t = gio()
      q('DELETE FROM the WHERE het_han<?').run(t); q('DELETE FROM ma WHERE het_han<?').run(t - 86400_000)
      q('DELETE FROM vet WHERE luc<?').run(t - 90 * 86400_000)
      q('DELETE FROM khach WHERE tao_luc<? AND id NOT IN (SELECT khach FROM the)').run(t - 7 * 86400_000)
    },
    dong: () => db.close(),
  }
}
