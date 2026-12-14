// AI 남은 한도 + 소셜 위젯 (Scriptable)
// 위젯 파라미터: quota = AI 한도, agents = AI 작업 현황, youtube = 유튜브 채널, social = 스레드·인스타
// 비공개 GitHub 저장소의 data.json을 읽는다.
// 토큰은 Scriptable 키체인에만 저장되고, 처음 앱에서 실행할 때 한 번 입력한다.
const REPO = "tokyonyang/ai-usage-widget";
const KEYCHAIN_KEY = "github_widget_token";

const FALLBACK = {
  updated_at: "2026-12-14T10:37:00+09:00",
  quota: [
    { name: "뮤즈", icon: "M", remaining: 63, reset: "D-1 리셋" },
    { name: "클로드", icon: "✳", remaining: 94, reset: "D-5 리셋" },
    { name: "제미나이", icon: "✦", remaining: 100, reset: "D-1 리셋" },
    { name: "지피티", icon: "◎", remaining: 95, reset: "D-5 리셋" },
    { name: "피클 1", icon: "P", remaining: 55, reset: "새벽 4시 리셋" },
    { name: "피클 2", icon: "P", remaining: null, reset: "확인 필요" }
  ],
  youtube: [
    { name: "썰도둑", handle: "", subs: 8, note: "메인" },
    { name: "아빠표 일본어", handle: "@appa.nihongo", subs: 2, note: "" },
    { name: "오티티라노", handle: "", subs: 2, note: "" },
    { name: "온플", handle: "@onplkr", subs: 1, note: "ASMR" },
    { name: "아이체험로그", handle: "@childlog_kr", subs: 0, note: "" },
    { name: "Japanese with Dad", handle: "@Daddy.nihongo", subs: 0, note: "" },
    { name: "TwistDose", handle: "", subs: 0, note: "" },
    { name: "話泥棒", handle: "", subs: 0, note: "" },
  ],
  social: {
    username: "hoho__0907",
    threads: { followers: 58, views_label: "7일 조회", views: "9", change: "-64%" },
    instagram: { followers: 302, views_label: "30일 조회", views: "확인 불가", change: "" }
  }
};

const BG = new Color("#f3efe7");
const WHITE = new Color("#2e3a34");
const DIM = new Color("#71827a");
const FAINT = new Color("#a9bcb1");
const YELLOW = new Color("#d9a441");

async function getToken(force) {
  if (!force && Keychain.contains(KEYCHAIN_KEY)) return Keychain.get(KEYCHAIN_KEY);
  if (!config.runsInApp) return null;
  const alert = new Alert();
  alert.title = "GitHub 토큰 입력";
  alert.message = force
    ? "저장된 토큰으로 데이터를 읽지 못했어. 읽기 전용 토큰을 다시 붙여넣어줘. 토큰은 이 아이폰 키체인에만 저장돼."
    : "ai-usage-widget 저장소 읽기 전용 토큰을 붙여넣어줘. 토큰은 이 아이폰 키체인에만 저장돼.";
  alert.addSecureTextField("토큰");
  alert.addAction("저장");
  alert.addCancelAction("취소");
  const idx = await alert.presentAlert();
  if (idx !== 0) return null;
  const token = alert.textFieldValue(0).trim();
  if (!token) return null;
  Keychain.set(KEYCHAIN_KEY, token);
  return token;
}

async function fetchData(token) {
  const req = new Request(`https://raw.githubusercontent.com/${REPO}/main/data.json?t=${Date.now()}`);
  req.timeoutInterval = 10;
  req.headers = {
    "Authorization": `Bearer ${token}`,
    "Accept": "application/vnd.github.raw+json",
    "X-GitHub-Api-Version": "2022-11-28"
  };
  const body = await req.loadString();
  if (!req.response || req.response.statusCode !== 200) return null;
  const data = JSON.parse(body);
  return data && Array.isArray(data.quota) && Array.isArray(data.youtube) ? data : null;
}

async function loadData() {
  try {
    const token = await getToken(false);
    if (!token) return FALLBACK;
    const data = await fetchData(token);
    if (data) return data;
    // 읽기에 실패해도 토큰을 다시 묻지 않는다. 토큰 교체는 앱 실행 메뉴에서만 한다.
    return FALLBACK;
  } catch (e) {
    return FALLBACK;
  }
}

function timeLabel(iso) {
  const d = new Date(iso);
  const h = d.getHours();
  const ampm = h < 12 ? "오전" : "오후";
  const hh = h % 12 === 0 ? 12 : h % 12;
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `${ampm} ${hh}:${mm} 기준`;
}

function arcPath(center, radius, start, end) {
  const path = new Path();
  const steps = Math.max(2, Math.ceil(Math.abs(end - start) / (Math.PI / 90)));
  for (let i = 0; i <= steps; i++) {
    const a = start + (end - start) * (i / steps);
    const pt = new Point(center.x + radius * Math.cos(a), center.y + radius * Math.sin(a));
    if (i === 0) path.move(pt); else path.addLine(pt);
  }
  return path;
}

function ringImage(pct, icon, accent, colorHex) {
  const size = 132;
  const ctx = new DrawContext();
  ctx.size = new Size(size, size);
  ctx.opaque = false;
  ctx.respectScreenScale = true;
  const center = new Point(size / 2, size / 2);
  const radius = 56;

  // 바탕 링 (Scriptable Path에는 addArc가 없어 작은 선분들로 그린다)
  const base = arcPath(center, radius, 0, Math.PI * 2);
  ctx.setStrokeColor(new Color("#e3ddd0"));
  ctx.setLineWidth(9);
  ctx.addPath(base);
  ctx.strokePath();

  // 남은 비율 링 (위에서 시계 방향)
  if (pct !== null && pct !== undefined) {
    const start = -Math.PI / 2;
    const arc = arcPath(center, radius, start, start + Math.PI * 2 * (pct / 100));
    ctx.setStrokeColor(colorHex ? new Color(colorHex) : (accent ? YELLOW : WHITE));
    ctx.setLineWidth(9);
    ctx.addPath(arc);
    ctx.strokePath();
  }

  ctx.setFont(Font.boldSystemFont(icon.length > 2 ? 34 : 44));
  ctx.setTextColor(pct === null || pct === undefined ? FAINT : WHITE);
  ctx.setTextAlignedCenter();
  ctx.drawTextInRect(icon, new Rect(0, size / 2 - 30, size, 60));
  return ctx.getImage();
}

function applyPastel(w) {
  const g = new LinearGradient();
  g.colors = [new Color("#f7f3ea"), new Color("#e9f2ec"), new Color("#eef0f7")];
  g.locations = [0, 0.55, 1];
  w.backgroundGradient = g;
  // 위젯을 탭하면 스크립트가 다시 실행되며 최신 데이터를 읽는다 (새로고침)
  w.refreshAfterDate = new Date(Date.now() + 30 * 60 * 1000);
}

function header(w, title, updatedAt) {
  const row = w.addStack();
  row.layoutHorizontally();
  row.centerAlignContent();
  const t = row.addText(title);
  t.font = Font.boldSystemFont(15);
  t.textColor = WHITE;
  row.addSpacer();
  const u = row.addText("↻ " + timeLabel(updatedAt));
  u.font = Font.systemFont(11);
  u.textColor = DIM;
}

function quotaWidget(data) {
  const w = new ListWidget();
  applyPastel(w);
  w.setPadding(14, 16, 12, 16);
  header(w, "남은 한도", data.updated_at);
  w.addSpacer(10);

  const row = w.addStack();
  row.layoutHorizontally();
  row.topAlignContent();

  data.quota.forEach((q, i) => {
    const col = row.addStack();
    col.layoutVertically();
    col.centerAlignContent();

    const img = col.addImage(ringImage(q.remaining, q.icon, i === 0));
    img.imageSize = new Size(44, 44);
    img.centerAlignImage();
    col.addSpacer(4);

    const pctRow = col.addStack();
    pctRow.layoutHorizontally();
    pctRow.centerAlignContent();
    const pct = pctRow.addText(q.remaining === null || q.remaining === undefined ? "—" : String(q.remaining));
    pct.font = Font.boldSystemFont(19);
    pct.textColor = i === 0 ? YELLOW : WHITE;
    if (q.remaining !== null && q.remaining !== undefined) {
      const sign = pctRow.addText("%");
      sign.font = Font.systemFont(12);
      sign.textColor = DIM;
    }
    col.addSpacer(2);

    const name = col.addText(q.name);
    name.font = Font.boldSystemFont(11);
    name.textColor = WHITE;
    name.centerAlignText();
    col.addSpacer(2);

    let resetLabel = q.reset;
    if (q.reset_date) {
      const today = new Date(); today.setHours(0, 0, 0, 0);
      const target = new Date(q.reset_date + "T00:00:00");
      const days = Math.round((target - today) / 86400000);
      resetLabel = days <= 0 ? "오늘 리셋" : `D-${days} 리셋`;
    }
    const reset = col.addText(resetLabel);
    reset.font = Font.systemFont(10);
    reset.textColor = DIM;
    reset.centerAlignText();

    if (i < data.quota.length - 1) row.addSpacer();
  });
  return w;
}

function quotaDetailWidget(data) {
  const w = new ListWidget();
  applyPastel(w);
  w.setPadding(16, 18, 14, 18);
  header(w, "AI 사용량", data.updated_at);
  for (let r = 0; r < 2; r++) {
    w.addSpacer(14);
    const row = w.addStack();
    row.layoutHorizontally();
    row.topAlignContent();
    data.quota.slice(r * 3, r * 3 + 3).forEach((q, i) => {
      const col = row.addStack();
      col.layoutVertically();
      col.centerAlignContent();
      const label = q.used === null || q.used === undefined ? "—" : q.used + "%";
      const img = col.addImage(ringImage(q.used, label, false, q.color));
      img.imageSize = new Size(72, 72);
      img.centerAlignImage();
      col.addSpacer(5);
      const name = col.addText(q.name);
      name.font = Font.boldSystemFont(16);
      name.textColor = q.color ? new Color(q.color) : WHITE;
      name.centerAlignText();
      (q.lines || []).forEach(line => {
        col.addSpacer(2);
        const t = col.addText(line);
        t.font = Font.systemFont(13);
        t.textColor = WHITE;
        t.centerAlignText();
      });
      col.addSpacer(2);
      const reset = col.addText(q.reset_text || q.reset || "");
      reset.font = Font.systemFont(11);
      reset.textColor = DIM;
      reset.centerAlignText();
      if (i < 2) row.addSpacer();
    });
  }
  return w;
}

function agentsWidget(data) {
  const w = new ListWidget();
  applyPastel(w);
  w.setPadding(16, 18, 14, 18);
  header(w, "AI 작업 현황", data.updated_at);
  (data.agents || []).forEach(a => {
    w.addSpacer(12);
    const row = w.addStack();
    row.layoutHorizontally();
    row.topAlignContent();
    const dot = row.addText("● ");
    dot.font = Font.systemFont(12);
    dot.textColor = a.status === "작업 중" ? new Color("#2ecc71") : FAINT;
    const name = row.addText(a.name);
    name.font = Font.boldSystemFont(15);
    name.textColor = WHITE;
    row.addSpacer(6);
    const st = row.addText(a.status);
    st.font = Font.systemFont(12);
    st.textColor = a.status === "작업 중" ? new Color("#2ecc71") : DIM;
    row.addSpacer();
    const up = row.addText(a.updated || "");
    up.font = Font.systemFont(11);
    up.textColor = FAINT;
    w.addSpacer(2);
    const focus = w.addText(a.focus || "");
    focus.font = Font.systemFont(13);
    focus.textColor = DIM;
    focus.lineLimit = 2;
  });
  return w;
}

function socialColumn(parent, title, s) {
  const col = parent.addStack();
  col.layoutVertically();
  const t = col.addText(title);
  t.font = Font.boldSystemFont(16);
  t.textColor = WHITE;
  col.addSpacer(8);
  const numRow = col.addStack();
  numRow.layoutHorizontally();
  numRow.bottomAlignContent();
  const num = numRow.addText(Number(s.followers).toLocaleString("ko-KR"));
  num.font = Font.boldSystemFont(38);
  num.textColor = WHITE;
  numRow.addSpacer(5);
  const unit = numRow.addText("팔로워");
  unit.font = Font.systemFont(12);
  unit.textColor = DIM;
  col.addSpacer(8);
  const sub = col.addText(`${s.views_label}  ${s.views}${s.change ? "  " + s.change : ""}`);
  sub.font = Font.systemFont(12);
  sub.textColor = DIM;
  return col;
}

function socialWidget(data) {
  const w = new ListWidget();
  applyPastel(w);
  w.setPadding(14, 16, 12, 16);
  header(w, data.social.username, data.updated_at);
  w.addSpacer(12);
  const row = w.addStack();
  row.layoutHorizontally();
  row.topAlignContent();
  socialColumn(row, "@  스레드", data.social.threads);
  row.addSpacer();
  const divider = row.addStack();
  divider.backgroundColor = new Color("#e3ddd0");
  divider.size = new Size(1, 92);
  row.addSpacer();
  socialColumn(row, "◎  인스타", data.social.instagram);
  return w;
}

function youtubeWidget(data) {
  const w = new ListWidget();
  applyPastel(w);
  w.setPadding(14, 16, 12, 16);
  const total = data.youtube.reduce((a, c) => a + (c.subs || 0), 0);
  header(w, `유튜브 채널 · 구독자 합계 ${total}명`, data.updated_at);
  w.addSpacer(10);
  const cols = w.addStack();
  cols.layoutHorizontally();
  cols.topAlignContent();
  const half = Math.ceil(data.youtube.length / 2);
  [data.youtube.slice(0, half), data.youtube.slice(half)].forEach((list, ci) => {
    const col = cols.addStack();
    col.layoutVertically();
    list.forEach((c, i) => {
      const row = col.addStack();
      row.layoutHorizontally();
      row.centerAlignContent();
      const name = row.addText(c.name);
      name.font = Font.boldSystemFont(13);
      name.textColor = WHITE;
      name.lineLimit = 1;
      row.addSpacer();
      const subs = row.addText(`${Number(c.subs).toLocaleString("ko-KR")}명`);
      subs.font = Font.boldSystemFont(14);
      subs.textColor = c.subs > 0 ? WHITE : DIM;
      col.addSpacer(1);
      const fmt = v => v === null || v === undefined ? "확인 필요" : Number(v).toLocaleString("ko-KR");
      const stats = col.addText(`조회 ${fmt(c.views)} · 재생 ${fmt(c.watch_hours)}시간`);
      stats.font = Font.systemFont(10);
      stats.textColor = DIM;
      stats.lineLimit = 1;
      if (i < list.length - 1) col.addSpacer(7);
    });
    if (ci === 0) cols.addSpacer(18);
  });
  return w;
}

const data = await loadData();
const kind = (args.widgetParameter || "quota").trim().toLowerCase();
const widget = kind === "agents" ? agentsWidget(data) : kind === "social" ? socialWidget(data) : kind === "youtube" ? youtubeWidget(data) : (config.widgetFamily === "large" ? quotaDetailWidget(data) : quotaWidget(data));
widget.refreshAfterDate = new Date(Date.now() + 30 * 60 * 1000);
Script.setWidget(widget);
if (config.runsInApp) {
  const menu = new Alert();
  menu.title = "위젯";
  menu.message = "위젯은 30분마다 자동으로 다시 읽고, 홈화면에서 탭해도 새로고침돼.";
  menu.addAction("지금 새로고침해서 미리보기");
  menu.addAction("토큰 다시 입력");
  menu.addCancelAction("닫기");
  const choice = await menu.presentSheet();
  if (choice === 0) {
    const fresh = await loadData();
    const w2 = kind === "agents" ? agentsWidget(fresh) : kind === "social" ? socialWidget(fresh) : kind === "youtube" ? youtubeWidget(fresh) : quotaDetailWidget(fresh);
    await w2.presentLarge();
  } else if (choice === 1) {
    await getToken(true);
  }
}
Script.complete();
