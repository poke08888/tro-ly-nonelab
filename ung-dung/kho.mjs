// Kho trên máy: tri thức, điều đã dặn, việc theo dõi, cảnh báo, đề xuất, vết. Một file SQLite, không gói ngoài (Node >= 22.13).
import { chmodSync, mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { DatabaseSync } from 'node:sqlite'

export const LOAI = ['luat', 'mau_sql', 'tai_lieu', 'lich_su']
/** Bỏ dấu tiếng Việt, kể cả đ, để "khoá nền" và "khoa nen" tìm ra nhau. */
export const boDau = (s) => String(s).normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase()
export const ngayVN = (t = Date.now()) => new Date(t + 7 * 3600_000).toISOString().slice(0, 10)
export const gioVN = (t = Date.now()) => new Date(t + 7 * 3600_000).toISOString().slice(0, 16).replace('T', ' ')

const LUOC_DO = `
PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000; PRAGMA secure_delete=ON;
CREATE TABLE IF NOT EXISTS tri_thuc(
  id INTEGER PRIMARY KEY, loai TEXT NOT NULL CHECK(loai IN ('luat','mau_sql','tai_lieu','lich_su')),
  tieu_de TEXT NOT NULL, noi_dung TEXT NOT NULL, nguon TEXT NOT NULL, ngay TEXT);
CREATE VIRTUAL TABLE IF NOT EXISTS tri_thuc_tim USING fts5(tieu_de, noi_dung, tokenize='unicode61');
CREATE TABLE IF NOT EXISTS nho(id INTEGER PRIMARY KEY AUTOINCREMENT, noi_dung TEXT NOT NULL, tao_luc INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS theo_doi(id INTEGER PRIMARY KEY AUTOINCREMENT, noi_dung TEXT NOT NULL, den_ngay TEXT, tao_luc INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS canh_bao(id INTEGER PRIMARY KEY, ngay TEXT NOT NULL, khoa TEXT NOT NULL, noi_dung TEXT NOT NULL, luc INTEGER NOT NULL, UNIQUE(ngay,khoa));
CREATE TABLE IF NOT EXISTS de_xuat(id INTEGER PRIMARY KEY AUTOINCREMENT, noi_dung TEXT NOT NULL, boi_canh TEXT, da_gui INTEGER NOT NULL DEFAULT 0, tao_luc INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS vet(id INTEGER PRIMARY KEY AUTOINCREMENT, luc INTEGER NOT NULL, viec TEXT NOT NULL, tham_so TEXT, ms INTEGER, loi INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS moc(ten TEXT PRIMARY KEY, gia_tri TEXT NOT NULL);
`

export function moKho(duong, { gio = Date.now } = {}) {
  if (duong !== ':memory:') mkdirSync(dirname(duong), { recursive: true, mode: 0o700 })
  const db = new DatabaseSync(duong)
  db.exec(LUOC_DO)
  if (duong !== ':memory:') chmodSync(duong, 0o600)
  const st = new Map()
  const q = (sql) => { let s = st.get(sql); if (!s) st.set(sql, (s = db.prepare(sql))); return s }
  const trongGiaoDich = (fn) => { db.exec('BEGIN IMMEDIATE'); try { const r = fn(); db.exec('COMMIT'); return r } catch (e) { db.exec('ROLLBACK'); throw e } }
  const them = (r) => Number(r.lastInsertRowid)
  const xoa = (bang, id) => { if (!q(`DELETE FROM ${bang} WHERE id=?`).run(Number(id)).changes) throw new Error(`Không có mục #${id}`) }

  return {
    db, gio,
    // ---- tri thức công ty: thay cả bộ mỗi lần cập nhật, không đụng điều đã dặn
    thayTriThuc(ds, ban) {
      if (!Array.isArray(ds) || !ds.length) throw new Error('Gói tri thức trống, giữ nguyên bản đang có.')
      trongGiaoDich(() => {
        db.exec('DELETE FROM tri_thuc; DELETE FROM tri_thuc_tim')
        for (const d of ds) {
          const id = them(q('INSERT INTO tri_thuc(loai,tieu_de,noi_dung,nguon,ngay) VALUES(?,?,?,?,?)').run(d.loai, d.tieuDe, d.noiDung, d.nguon, d.ngay ?? null))
          q('INSERT INTO tri_thuc_tim(rowid,tieu_de,noi_dung) VALUES(?,?,?)').run(id, boDau(d.tieuDe), boDau(d.noiDung))
        }
        this.datMoc('ban_tri_thuc', ban)
      })
    },
    luat: () => q("SELECT id,tieu_de,noi_dung,ngay FROM tri_thuc WHERE loai='luat' ORDER BY id").all(),
    timTriThuc(cau, { loai, so = 8 } = {}) {
      const tu = [...new Set(boDau(cau).match(/[\p{L}\p{N}]+/gu) ?? [])].slice(0, 12)
      if (!tu.length) return []
      const lay = (noi) => q(`SELECT t.id,t.loai,t.tieu_de,t.ngay,t.nguon,substr(t.noi_dung,1,320) AS trich
        FROM tri_thuc_tim f JOIN tri_thuc t ON t.id=f.rowid WHERE tri_thuc_tim MATCH ? ${loai ? 'AND t.loai=?' : ''}
        ORDER BY CASE t.loai WHEN 'luat' THEN 0 WHEN 'mau_sql' THEN 1 ELSE 2 END, bm25(tri_thuc_tim,3.0,1.0), t.ngay DESC LIMIT ?`)
        .all(...[tu.map((x) => `"${x}"`).join(noi), ...(loai ? [loai] : []), so])
      // Khớp đủ mọi từ lên trước, còn chỗ thì thêm mục khớp một phần.
      const du = lay(' ')
      return du.length >= so ? du : [...du, ...lay(' OR ').filter((x) => !du.some((y) => y.id === x.id))].slice(0, so)
    },
    docTriThuc: (id) => q('SELECT * FROM tri_thuc WHERE id=?').get(Number(id)),

    // ---- điều đã dặn: người dùng xem, sửa, xoá được từng điều; xoá là mất thật
    dsNho: () => q('SELECT * FROM nho ORDER BY id DESC').all(),
    ghiNho(noiDung, thayCho) {
      return trongGiaoDich(() => {
        if (thayCho != null) xoa('nho', thayCho)
        return noiDung ? them(q('INSERT INTO nho(noi_dung,tao_luc) VALUES(?,?)').run(noiDung, gio())) : null
      })
    },
    xoaNho: (id) => xoa('nho', id),

    // ---- việc theo dõi: bản tin sáng xem từng việc tới hết hạn
    themTheoDoi: (noiDung, denNgay) => them(q('INSERT INTO theo_doi(noi_dung,den_ngay,tao_luc) VALUES(?,?,?)').run(noiDung, denNgay ?? null, gio())),
    dsTheoDoi: () => q('SELECT * FROM theo_doi WHERE den_ngay IS NULL OR den_ngay>=? ORDER BY id').all(ngayVN(gio())),
    xoaTheoDoi: (id) => xoa('theo_doi', id),

    // ---- cảnh báo: mỗi chuyện báo một lần trong ngày
    ghiCanhBao: (khoa, noiDung) => q('INSERT OR IGNORE INTO canh_bao(ngay,khoa,noi_dung,luc) VALUES(?,?,?,?)').run(ngayVN(gio()), khoa, noiDung, gio()).changes > 0,
    dsCanhBao: (ngay = ngayVN(gio())) => q('SELECT * FROM canh_bao WHERE ngay=? ORDER BY id').all(ngay),

    // ---- đề xuất thành luật chung: nằm chờ trên máy tới khi người dùng gửi
    deXuat: (noiDung, boiCanh) => them(q('INSERT INTO de_xuat(noi_dung,boi_canh,tao_luc) VALUES(?,?,?)').run(noiDung, boiCanh ?? null, gio())),
    dsDeXuat: () => q('SELECT * FROM de_xuat WHERE da_gui=0 ORDER BY id').all(),
    daGuiDeXuat: (ids) => { for (const i of ids) q('UPDATE de_xuat SET da_gui=1 WHERE id=?').run(i) },

    // ---- vết: câu tra đứng sau mỗi con số
    ghiVet: (viec, thamSo) => them(q('INSERT INTO vet(luc,viec,tham_so) VALUES(?,?,?)').run(gio(), viec, JSON.stringify(thamSo ?? {}).slice(0, 8000))),
    suaVet: (id, ms, loi) => q('UPDATE vet SET ms=?,loi=? WHERE id=?').run(ms, loi ? 1 : 0, id),
    motVet: (id) => q('SELECT * FROM vet WHERE id=?').get(Number(id)),

    moc: (ten) => q('SELECT gia_tri FROM moc WHERE ten=?').get(ten)?.gia_tri ?? null,
    datMoc: (ten, v) => q('INSERT INTO moc VALUES(?,?) ON CONFLICT(ten) DO UPDATE SET gia_tri=excluded.gia_tri').run(ten, String(v)),
    don() { const t = gio() - 90 * 86400_000; q('DELETE FROM vet WHERE luc<?').run(t); q('DELETE FROM canh_bao WHERE luc<?').run(t) },
    dong: () => db.close(),
  }
}
