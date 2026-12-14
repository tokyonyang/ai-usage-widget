// Muse · Claude · GPT 사용량 위젯 (Scriptable, 중간 크기)
// 한 줄에 세 개, 큰 숫자 + 채움 바. 흰색·베이지·노란색만 사용.
// 가운데 큰 숫자: Muse는 주간 %, Claude·GPT는 5시간 %.
// 데이터는 비공개 저장소 ai-usage-widget의 data.json을 읽는다 (5분마다 재확인).
// 직접 입력한 값은 키체인에 저장되고, 자동 확인이 실패해도 지워지지 않는다.
// 앱에서 실행하면 직접 입력 메뉴가 뜬다. 비밀값은 보안 입력창으로만 받는다.
const REPO = "tokyonyang/ai-usage-widget";
const TOKEN_KEY = "github_widget_token";
const MANUAL_KEY = "ai_usage_manual";

const INK = new Color("#2b2822");
const SUB = new Color("#8a7f68");
const TRACK = new Color("#efe8d8");
const FILL = new Color("#f2c94c");
const BEIGE = new Color("#faf6ec");

const FALLBACK = {
  muse: { main: 37, lines: ["주간 37%", "리셋 12/15 9:15"] },
  claude: { main: 2, lines: ["5h 2%", "주간 6%"] },
  gpt: { main: 23, lines: ["5h 23%", "주간 5%"] }
};

async function getToken() {
  if (Keychain.contains(TOKEN_KEY)) return Keychain.get(TOKEN_KEY);
  if (!config.runsInApp) return null;
  const alert = new Alert();
  alert.title = "GitHub 토큰 입력";
  alert.message = "ai-usage-widget 저장소 읽기 전용 토큰을 붙여넣어줘. 토큰은 이 아이폰 키체인에만 저장돼.";
  alert.addSecureTextField("토큰");
  alert.addAction("저장");
  alert.addCancelAction("취소");
  if (await alert.presentAlert() !== 0) return null;
  const token = alert.textFieldValue(0).trim();
  if (!token) return null;
  Keychain.set(TOKEN_KEY, token);
  return token;
}

function manualValues() {
  try {
    return Keychain.contains(MANUAL_KEY) ? JSON.parse(Keychain.get(MANUAL_KEY)) : {};
  } catch (e) { return {}; }
}

async function fetchQuota() {
  const token = await getToken();
  if (!token) return null;
  try {
    const req = new Request(`https://api.github.com/repos/${REPO}/contents/data.json?t=${Date.now()}`);
    req.timeoutInterval = 10;
    req.headers = {
      "Authorization": `Bearer ${token}`,
      "Accept": "application/vnd.github.raw+json",
      "X-GitHub-Api-Version": "2022-11-28"
    };
    const body = await req.loadString();
    if (!req.response || req.response.statusCode !== 200) return null;
    const data = JSON.parse(body);
    if (!data || !Array.isArray(data.quota)) return null;
    const byName = {};
    data.quota.forEach(q => { byName[q.name] = q; });
    const pick = (q, mainLineIdx) => {
      if (!q) return null;
      const lines = (q.lines || []).slice(0, 2);
      let main = null;
      const m = lines[mainLineIdx] && lines[mainLineIdx].match(/(\d+)%/);
      if (m) main = Number(m[1]);
      else if (q.used !== null && q.used !== undefined) main = q.used;
      return { main, lines };
    };
    return {
      muse: pick(byName["뮤즈"], 0),
      claude: pick(byName["클로드"], 0),
      gpt: pick(byName["지피티"], 0)
    };
  } catch (e) { return null; }
}

async function loadValues() {
  const auto = await fetchQuota();
  const manual = manualValues();
  const out = {};
  ["muse", "claude", "gpt"].forEach(k => {
    // 직접 입력값이 있으면 우선, 자동 확인 실패 시에도 지우지 않는다
    out[k] = manual[k] || (auto && auto[k]) || FALLBACK[k];
  });
  return out;
}

function barImage(pct) {
  const w = 300, h = 24;
  const ctx = new DrawContext();
  ctx.size = new Size(w, h);
  ctx.opaque = false;
  ctx.respectScreenScale = true;
  const track = new Path();
  track.addRoundedRect(new Rect(0, 0, w, h), h / 2, h / 2);
  ctx.setFillColor(TRACK);
  ctx.addPath(track);
  ctx.fillPath();
  if (pct !== null && pct !== undefined && pct > 0) {
    const fw = Math.max(h, w * Math.min(pct, 100) / 100);
    const fill = new Path();
    fill.addRoundedRect(new Rect(0, 0, fw, h), h / 2, h / 2);
    ctx.setFillColor(FILL);
    ctx.addPath(fill);
    ctx.fillPath();
  }
  return ctx.getImage();
}

function column(parent, name, v) {
  const col = parent.addStack();
  col.layoutVertically();
  col.centerAlignContent();
  const title = col.addText(name);
  title.font = Font.boldSystemFont(15);
  title.textColor = INK;
  title.centerAlignText();
  col.addSpacer(2);
  const pct = col.addText(v.main === null || v.main === undefined ? "—" : v.main + "%");
  pct.font = Font.boldSystemFont(34);
  pct.textColor = INK;
  pct.centerAlignText();
  col.addSpacer(5);
  const bar = col.addImage(barImage(v.main));
  bar.imageSize = new Size(92, 8);
  bar.centerAlignImage();
  (v.lines || []).slice(0, 2).forEach(line => {
    col.addSpacer(3);
    const t = col.addText(line);
    t.font = Font.systemFont(11);
    t.textColor = SUB;
    t.centerAlignText();
    t.lineLimit = 1;
  });
}

async function manualInput() {
  const alert = new Alert();
  alert.title = "직접 입력";
  alert.message = "자동으로 못 읽는 값을 직접 넣어줘. 비워두면 기존 값을 유지해.";
  alert.addTextField("Claude 5h %", "");
  alert.addTextField("Claude 주간 %", "");
  alert.addTextField("GPT 5h %", "");
  alert.addTextField("GPT 주간 %", "");
  alert.addAction("저장");
  alert.addCancelAction("취소");
  if (await alert.presentAlert() !== 0) return;
  const num = i => {
    const v = alert.textFieldValue(i).trim();
    return v === "" ? null : Number(v);
  };
  const manual = manualValues();
  const c5 = num(0), cw = num(1), g5 = num(2), gw = num(3);
  if (c5 !== null || cw !== null) {
    manual.claude = {
      main: c5 !== null ? c5 : (manual.claude ? manual.claude.main : null),
      lines: [`5h ${c5 !== null ? c5 : "?"}%`, `주간 ${cw !== null ? cw : "?"}%`]
    };
  }
  if (g5 !== null || gw !== null) {
    manual.gpt = {
      main: g5 !== null ? g5 : (manual.gpt ? manual.gpt.main : null),
      lines: [`5h ${g5 !== null ? g5 : "?"}%`, `주간 ${gw !== null ? gw : "?"}%`]
    };
  }
  Keychain.set(MANUAL_KEY, JSON.stringify(manual));
}

const values = await loadValues();
const widget = new ListWidget();
widget.backgroundColor = BEIGE;
widget.setPadding(12, 14, 10, 14);
widget.refreshAfterDate = new Date(Date.now() + 5 * 60 * 1000);
const row = widget.addStack();
row.layoutHorizontally();
row.topAlignContent();
column(row, "Muse", values.muse);
row.addSpacer();
column(row, "Claude", values.claude);
row.addSpacer();
column(row, "GPT", values.gpt);
Script.setWidget(widget);
if (config.runsInApp) {
  const menu = new Alert();
  menu.title = "AI 사용량";
  menu.addAction("미리보기");
  menu.addAction("직접 입력");
  menu.addCancelAction("닫기");
  const choice = await menu.presentSheet();
  if (choice === 0) await widget.presentMedium();
  else if (choice === 1) await manualInput();
}
Script.complete();
