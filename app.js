import { parseEntry, parseAsset, assetIntent, normalize } from './parse.js';

/* ------------------------------- vocabulary -------------------------------- */
const OUT_CATS = [
    { id: 'food', label: 'أكل وشرب', emoji: '🍽️', bucket: 'living' },
    { id: 'transport', label: 'مواصلات', emoji: '🚌', bucket: 'living' },
    { id: 'study', label: 'دروس وكتب', emoji: '📚', bucket: 'living' },
    { id: 'clothes', label: 'ملابس', emoji: '👕', bucket: 'living' },
    { id: 'health', label: 'صحة', emoji: '🩺', bucket: 'living' },
    { id: 'fun', label: 'ترفيه وخرج', emoji: '🎮', bucket: 'living' },
    { id: 'home', label: 'بيت وفواتير', emoji: '🏠', bucket: 'living' },
    { id: 'give', label: 'هدايا وصدقة', emoji: '🎁', bucket: 'living' },
    { id: 'debt', label: 'سداد ديون', emoji: '🧾', bucket: 'debt' },
    { id: 'other', label: 'أخرى', emoji: '➕', bucket: 'living' },
];
const IN_CATS = [
    { id: 'work', label: 'شغل', emoji: '🧰', bucket: 'living' },
    { id: 'pocket', label: 'مصروف جيب', emoji: '💵', bucket: 'living' },
    { id: 'return', label: 'عائد وأرباح', emoji: '📈', bucket: 'living' },
    { id: 'gift-in', label: 'هدية', emoji: '🎀', bucket: 'living' },
    { id: 'other-in', label: 'أخرى', emoji: '➕', bucket: 'living' },
];
const ALL_CATS = [...OUT_CATS, ...IN_CATS];
const catOf = id => ALL_CATS.find(c => c.id === id) || { id, label: 'أخرى', emoji: '➕', bucket: 'living' };

const ASSET_KINDS = {
    property: { label: 'عقار', emoji: '🏠' },
    gold: { label: 'دهب', emoji: '🥇' },
    deposit: { label: 'وديعة أو شهادة', emoji: '🏦' },
    stocks: { label: 'أسهم', emoji: '📈' },
    vehicle: { label: 'عربية', emoji: '🚗' },
    cash: { label: 'كاش', emoji: '💵' },
};
const assetKindOf = k => ASSET_KINDS[k] || { label: 'أصل', emoji: '📦' };

const TABS = [
    { id: 'home', label: 'الدفتر' },
    { id: 'assets', label: 'أصول' },
    { id: 'plans', label: 'التزامات' },
    { id: 'analysis', label: 'تحليل' },
    { id: 'settings', label: 'إعدادات' },
];

/* --------------------------------- state ---------------------------------- */
const KEY = 'daftar.v1';
const DEFAULT_STATE = {
    v: 1,
    txs: [],
    assets: [],
    plans: [],
    prefs: { currency: 'ج.م', theme: 'light', budgets: {}, goal: { amount: 0, date: '' }, remindAt: '21:00', hidden: [] },
};

let state = loadState();
let ui = {
    tab: 'home',
    text: '',
    kind: null,
    cat: null,
    amount: null,
    edit: null,
    q: null,
    hint: '',
    listening: false,
    filter: { kind: 'all', month: 'cur', cat: 'all' },
    toast: null,
    assetText: '',
};

function loadState() {
    try {
        const raw = localStorage.getItem(KEY);
        if (!raw) return structuredClone(DEFAULT_STATE);
        const parsed = JSON.parse(raw);
        return {
            ...structuredClone(DEFAULT_STATE),
            ...parsed,
            txs: Array.isArray(parsed.txs) ? parsed.txs.filter(t => t && typeof t.a === 'number' && typeof t.d === 'string') : [],
            assets: Array.isArray(parsed.assets) ? parsed.assets : [],
            plans: Array.isArray(parsed.plans) ? parsed.plans : [],
            prefs: { ...DEFAULT_STATE.prefs, ...(parsed.prefs || {}) },
        };
    } catch (e) {
        return structuredClone(DEFAULT_STATE);
    }
}

let storageWarn = '';
function save() {
    try {
        localStorage.setItem(KEY, JSON.stringify(state));
        storageWarn = '';
    } catch (e) {
        storageWarn = 'مش قادر أحفظ على الجهاز (المساحة اتملت أو المتصفح مانع التخزين). اعمل نسخة احتياطية دلوقتي.';
    }
}

/* -------------------------------- helpers --------------------------------- */
const AR = '٠١٢٣٤٥٦٧٨٩';
const FA = '۰۱۲۳۴۵۶۷۸۹';
const latin = s => String(s).replace(/[٠-٩]/g, d => String(AR.indexOf(d))).replace(/[۰-۹]/g, d => String(FA.indexOf(d)));
const num = s => {
    const v = Number(latin(s).replace(/[^\d.]/g, ''));
    return Number.isFinite(v) ? v : 0;
};
const piastres = v => Math.round(v * 100);
const fmt = p => (p / 100).toLocaleString('en-US', { minimumFractionDigits: Math.abs(p % 100) > 0 ? 2 : 0, maximumFractionDigits: 2 });
const money = p => `${fmt(p)} ${state.prefs.currency}`;
const todayISO = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const monthOf = d => d.slice(0, 7);
const MONTH_FMT = new Intl.DateTimeFormat('ar-EG-u-nu-latn', { month: 'long', year: 'numeric' });
const DAY_FMT = new Intl.DateTimeFormat('ar-EG-u-nu-latn', { weekday: 'long', day: 'numeric', month: 'long' });
const monthLabel = m => MONTH_FMT.format(new Date(`${m}-01T12:00:00`));
const dayLabel = d => DAY_FMT.format(new Date(`${d}T12:00:00`));
const pct = v => `${Math.abs(v % 1) > 0.05 ? v.toFixed(1) : Math.round(v)}%`;
const amt = p => `<span dir="ltr">${fmt(p)}</span>`;
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = p => `${p}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
const shiftMonth = (m, delta) => {
    const [y, mm] = m.split('-').map(Number);
    const d = new Date(y, mm - 1 + delta, 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};
const daysInMonth = m => {
    const [y, mm] = m.split('-').map(Number);
    return new Date(y, mm, 0).getDate();
};
function haptic(ms = 12) {
    try { navigator.vibrate && navigator.vibrate(ms); } catch (e) { /* not supported */ }
}

const INSTALLMENT_HINT = ['قسط', 'اقساط', 'تقسيط'];
const RECURRING_HINT = ['اشتراك', 'كل شهر', 'شهري', 'شهريه', 'ايجار', 'باقه'];
const planKindOf = text => {
    const s = normalize(text);
    if (INSTALLMENT_HINT.some(w => s.includes(normalize(w)))) return 'installment';
    if (RECURRING_HINT.some(w => s.includes(normalize(w)))) return 'recurring';
    return null;
};
function planFor(text, plans) {
    const s = normalize(text);
    for (const p of plans) {
        if (p.done) continue;
        const words = normalize(p.n).split(' ').filter(w => w.length > 2);
        if (words.length && words.every(w => s.includes(w))) return p;
    }
    return null;
}

/* ------------------------------- rendering -------------------------------- */
const $ = sel => document.querySelector(sel);
const esc4 = v => esc(v);

function renderAll() {
    document.documentElement.dataset.theme = state.prefs.theme === 'dark' ? 'dark' : 'light';
    $('#head-sub').textContent = monthLabel(todayISO().slice(0, 7));
    renderSummary();
    renderTabs();
    renderScreen();
    renderBanner();
    renderToast();
}

function renderSummary() {
    const month = todayISO().slice(0, 7);
    const inMonth = state.txs.filter(t => monthOf(t.d) === month);
    const income = inMonth.filter(t => t.k === 'in').reduce((s, t) => s + t.a, 0);
    const expense = inMonth.filter(t => t.k === 'out').reduce((s, t) => s + t.a, 0);
    const due = state.plans.filter(p => !p.done).reduce((s, p) => s + p.monthly, 0);
    $('#summary').innerHTML = `
        <div class="d-home-sum">
            <div class="d-home-sum-item"><span>دخل الشهر</span><span class="d-money"><span dir="ltr">${fmt(income)}</span><span class="d-cur">${esc(state.prefs.currency)}</span></span></div>
            <div class="d-home-sum-item"><span>مصروف الشهر</span><span class="d-money"><span dir="ltr">${fmt(expense)}</span><span class="d-cur">${esc(state.prefs.currency)}</span></span></div>
            <div class="d-home-sum-item is-net"><span>الفرق</span><span class="d-money"><span dir="ltr">${fmt(income - expense)}</span><span class="d-cur">${esc(state.prefs.currency)}</span></span></div>
            <div class="d-home-sum-item is-due"><span>التزامات الشهر</span><span class="d-money"><span dir="ltr">${fmt(due)}</span><span class="d-cur">${esc(state.prefs.currency)}</span></span></div>
        </div>`;
}

function renderTabs() {
    $('#tabs').innerHTML = TABS.map(t => `
        <button type="button" class="d-tab" data-action="tab" data-tab="${t.id}" aria-current="${ui.tab === t.id ? 'page' : 'false'}">${t.label}</button>`).join('');
}

function renderBanner() {
    const el = $('#banner');
    const parts = [];
    if (storageWarn) parts.push(`<div class="d-remind" role="status"><span>${esc(storageWarn)}</span></div>`);
    const month = todayISO().slice(0, 7);
    const loggedToday = state.txs.some(t => t.d === todayISO());
    const now = new Date();
    const nowHM = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    if (!loggedToday && nowHM >= state.prefs.remindAt) {
        parts.push(`<div class="d-remind" role="status"><span>لسه مسجلتش حركة النهاردة.</span><button type="button" class="d-link" data-action="tab" data-tab="home">سجّل</button></div>`);
    }
    el.innerHTML = parts.join('');
}

let toastTimer = null;
function toast(msg, undoFn) {
    ui.toast = { msg, undoFn };
    renderToast();
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { ui.toast = null; renderToast(); }, 5000);
}
function renderToast() {
    let el = $('#toast');
    if (!ui.toast) { if (el) el.remove(); return; }
    if (!el) {
        el = document.createElement('div');
        el.id = 'toast';
        el.className = 'd-toast';
        document.body.appendChild(el);
    }
    el.innerHTML = `<span>${esc(ui.toast.msg)}</span>${ui.toast.undoFn ? '<button type="button" data-action="undo">تراجع</button>' : ''}`;
}

function renderScreen() {
    const map = { home: homeScreen, assets: assetsScreen, plans: plansScreen, analysis: analysisScreen, settings: settingsScreen };
    $('#screen').innerHTML = (map[ui.tab] || homeScreen)();
    if (ui.tab === 'home') renderParse();
}

/* --------------------------------- home ----------------------------------- */
function homeScreen() {
    const p = parseEntry(ui.text, todayISO());
    const kind = ui.kind || p.kind;
    return `
    <section class="d-composer">
        <div class="d-ledger-pick" role="group" aria-label="الدفتر">
            <button type="button" class="d-ledger-btn ${kind === 'out' ? 'is-active' : ''}" data-action="kind" data-kind="out">دفتر المصروفات</button>
            <button type="button" class="d-ledger-btn ${kind === 'in' ? 'is-active is-in' : ''}" data-action="kind" data-kind="in">دفتر الإيرادات</button>
        </div>
        <div class="d-say">
            <textarea id="say" class="d-say-input" rows="2" placeholder="اكتب أو اتكلم… «صرفت 50 جنيه أكل»" aria-label="جملتك">${esc(ui.text)}</textarea>
            <button type="button" class="d-mic ${ui.listening ? 'is-live' : ''}" data-action="mic" aria-label="اتكلم">🎙️</button>
        </div>
        <div id="parse" class="d-parse"></div>
        <div id="qslot">${ui.q ? questionCard() : ''}</div>
        ${ui.hint ? `<p class="d-hint" role="status">${esc(ui.hint)}</p>` : ''}
        <button type="button" class="d-btn is-primary is-wide" data-action="save">${ui.edit ? 'احفظ التعديل' : assetIntent(ui.text) ? 'ضيف الأصل' : kind === 'in' ? 'سجّل الدخل' : 'سجّل المصروف'}</button>
        ${ui.edit ? `<button type="button" class="d-btn is-danger is-wide" data-action="del-editing">امسح الحركة</button>` : ''}
    </section>
    <div id="ledger">${ledgerHtml()}</div>`;
}

function renderParse() {
    const slot = $('#parse');
    if (!slot) return;
    if (!ui.text.trim()) { slot.innerHTML = `<p class="d-composer-hint">اكتب أو اتكلم بجملتك: «قبضت 300 من الشغل»، «صرفت 50 جنيه أكل»، «شقة بإيجار 3000 في الشهر».</p>`; return; }
    if (assetIntent(ui.text)) {
        const a = parseAsset(ui.text);
        const k = assetKindOf(a.kind);
        slot.innerHTML = `
            <span class="d-parse-label">أصل:</span>
            <span class="d-pchip">${k.emoji} ${esc(k.label)}</span>
            ${a.value > 0 ? `<span class="d-pchip">${fmt(piastres(a.value))} ${esc(state.prefs.currency)}</span>` : ''}
            ${a.monthly > 0 ? `<span class="d-pchip">إيجار ${fmt(piastres(a.monthly))} / شهر</span>` : ''}
            ${a.rate > 0 ? `<span class="d-pchip">فايدة ${a.rate}%</span>` : ''}
            ${a.grams > 0 ? `<span class="d-pchip">${a.grams} جرام</span>` : ''}`;
        return;
    }
    const p = parseEntry(ui.text, todayISO());
    const kind = ui.kind || p.kind;
    const cat = ui.cat || p.cat;
    const amount = ui.amount != null ? ui.amount : piastres(p.amount);
    slot.innerHTML = `
        <span class="d-parse-label">فهمت:</span>
        <span class="d-pchip">${kind === 'in' ? 'دخل' : 'مصروف'}</span>
        <button type="button" class="d-pchip" data-action="amount-chip">${amount > 0 ? `${fmt(amount)} ${esc(state.prefs.currency)}` : 'مبلغ؟'}</button>
        <button type="button" class="d-pchip" data-action="cat-chip">${catOf(cat).emoji} ${esc(catOf(cat).label)}</button>
        ${p.dateFrom === 'word' ? `<span class="d-pchip is-quiet">${p.date === todayISO() ? 'النهاردة' : esc(dayLabel(p.date))}</span>` : ''}
        ${ui.catOpen ? `<div class="d-chips-row is-tight">${(kind === 'out' ? OUT_CATS : IN_CATS).filter(c => !state.prefs.hidden.includes(c.id)).map(c => `<button type="button" class="d-chip" data-action="pick-cat" data-cat="${c.id}" data-active="${cat === c.id ? '1' : '0'}">${c.emoji} ${c.label}</button>`).join('')}</div>` : ''}
        ${ui.amountOpen ? `<div class="d-inline"><input class="d-input" id="amount-input" inputmode="decimal" dir="ltr" placeholder="المبلغ" value="${amount > 0 ? amount / 100 : ''}" /><button type="button" class="d-link" data-action="amount-done">تم</button></div>` : ''}`;
    if (ui.amountOpen) $('#amount-input')?.focus();
}

function ledgerHtml() {
    const month = ui.filter.month === 'all' ? 'all' : todayISO().slice(0, 7);
    let rows = state.txs.slice();
    if (month !== 'all') rows = rows.filter(t => monthOf(t.d) === month);
    if (ui.filter.kind !== 'all') rows = rows.filter(t => t.k === ui.filter.kind);
    if (ui.filter.cat !== 'all') rows = rows.filter(t => t.c === ui.filter.cat);
    rows.sort((a, b) => (a.d === b.d ? b.s - a.s : a.d < b.d ? 1 : -1));
    const cats = [...new Set(rows.map(t => t.c))];
    const totalIn = rows.filter(t => t.k === 'in').reduce((s, t) => s + t.a, 0);
    const totalOut = rows.filter(t => t.k === 'out').reduce((s, t) => s + t.a, 0);

    const groups = new Map();
    for (const t of rows) {
        if (!groups.has(t.d)) groups.set(t.d, []);
        groups.get(t.d).push(t);
    }

    const body = rows.length === 0
        ? `<div class="d-empty"><p class="d-empty-title">${state.txs.length ? 'مفيش حركات بالفلتر ده' : 'لسه مفيش حركة'}</p><p class="d-empty-hint">${state.txs.length ? 'غيّر الفلتر أو سجّل حركة جديدة.' : 'اكتب جملة واحدة فوق وخلاص. مش محتاج تختار حاجة.'}</p></div>`
        : [...groups.entries()].map(([d, list]) => {
            const net = list.reduce((s, t) => s + (t.k === 'in' ? t.a : -t.a), 0);
            return `<div class="d-daygroup">
                <div class="d-dayhead"><span>${esc(dayLabel(d))}</span><span class="${net >= 0 ? 'is-in' : 'is-out'}"><span dir="ltr">${net >= 0 ? '+' : '−'}${fmt(Math.abs(net))}</span></span></div>
                <ul class="d-list">${list.map(t => `
                    <li class="d-item" data-action="edit" data-id="${t.id}">
                        <span class="d-item-emoji">${catOf(t.c).emoji}</span>
                        <span class="d-item-main">
                            <span class="d-item-name">${esc(catOf(t.c).label)}${t.plan ? '<span class="d-badge">التزام</span>' : ''}</span>
                            ${t.n ? `<span class="d-item-sub">«${esc(t.n)}»</span>` : ''}
                        </span>
                        <span class="d-item-amt ${t.k === 'in' ? 'is-in' : 'is-out'}"><span dir="ltr">${t.k === 'in' ? '+' : '−'}${fmt(t.a)}</span></span>
                        <button type="button" class="d-icon-btn" data-action="del" data-id="${t.id}" aria-label="حذف">✕</button>
                    </li>`).join('')}</ul>
            </div>`;
        }).join('');

    return `
        <div class="d-chips-row is-ledgers">
            <button type="button" class="d-chip" data-action="filter-kind" data-kind="all" data-active="${ui.filter.kind === 'all' ? '1' : '0'}">الكل</button>
            <button type="button" class="d-chip" data-action="filter-kind" data-kind="out" data-active="${ui.filter.kind === 'out' ? '1' : '0'}">مصروفات</button>
            <button type="button" class="d-chip" data-action="filter-kind" data-kind="in" data-active="${ui.filter.kind === 'in' ? '1' : '0'}">إيرادات</button>
            <button type="button" class="d-chip" data-action="filter-month" data-month="${ui.filter.month === 'all' ? 'cur' : 'all'}" data-active="${ui.filter.month === 'all' ? '1' : '0'}">${ui.filter.month === 'all' ? 'كل الشهور' : 'الشهر ده'}</button>
        </div>
        ${cats.length > 1 ? `<div class="d-chips-row"><button type="button" class="d-chip" data-action="filter-cat" data-cat="all" data-active="${ui.filter.cat === 'all' ? '1' : '0'}">كل التصنيفات</button>${cats.map(c => `<button type="button" class="d-chip" data-action="filter-cat" data-cat="${c}" data-active="${ui.filter.cat === c ? '1' : '0'}">${catOf(c).emoji} ${catOf(c).label}</button>`).join('')}</div>` : ''}
        <div class="d-sumline"><span>دخل ${fmt(totalIn)}</span><span>مصروف ${fmt(totalOut)}</span><span>${rows.length} حركة</span></div>
        ${body}`;
}

/* ------------------------------ question card ------------------------------ */
function questionCard() {
    const q = ui.q;
    if (!q) return '';
    if (q.type === 'amount') {
        return `<div class="d-q">
            <p class="d-q-title">الجملة دي محتاجة مبلغ</p>
            <p class="d-q-hint">«${esc(q.text)}» — كام؟</p>
            <div class="d-inline"><input class="d-input" id="q-amount" inputmode="decimal" dir="ltr" placeholder="المبلغ" autofocus /><button type="button" class="d-link" data-action="q-amount-save">سجّل</button></div>
            <div class="d-q-actions"><button type="button" class="d-link is-quiet" data-action="q-close">سيبها</button></div>
        </div>`;
    }
    if (q.type === 'assetValue') {
        const a = state.assets.find(x => x.id === q.id);
        return `<div class="d-q">
            <p class="d-q-title">${esc(a ? a.name : 'الأصل')} قيمته كام؟</p>
            <p class="d-q-hint">عشان أحسب العائد ونصيبه من ثروتك. لو مش عارف، سيبه وأنا أفكرك بعدين.</p>
            <div class="d-inline"><input class="d-input" id="q-value" inputmode="decimal" dir="ltr" placeholder="القيمة بالجنيه" autofocus /><button type="button" class="d-link" data-action="q-asset-value">احفظ</button></div>
            <div class="d-q-actions"><button type="button" class="d-link is-quiet" data-action="q-close">مش عارف دلوقتي</button></div>
        </div>`;
    }
    if (q.type === 'tenth') {
        return `<div class="d-q">
            <p class="d-q-title">الدخل ده عليه عُشر</p>
            <p class="d-q-hint">حجزت <span dir="ltr">${fmt(Math.round(q.amount * 0.1))}</span> ${esc(state.prefs.currency)} لنفسك قبل ما تصرفه؟</p>
            <div class="d-q-actions">
                <button type="button" class="d-btn is-primary" data-action="tenth" data-yes="1">أيوه، حجزته</button>
                <button type="button" class="d-link is-quiet" data-action="tenth" data-yes="0">لسه</button>
            </div>
        </div>`;
    }
    if (q.type === 'plan') {
        return `<div class="d-q">
            <p class="d-q-title">ده التزام متكرر — أتابعه معاك؟</p>
            <p class="d-q-hint">«${esc(q.text)}» · سجلت <span dir="ltr">${fmt(q.amount)}</span> ${esc(state.prefs.currency)}. عشان أحسبه في كل شهر:</p>
            <div class="d-inline"><input class="d-input" id="q-remaining" inputmode="decimal" dir="ltr" placeholder="فاضل كام" /><input class="d-input" id="q-months" inputmode="numeric" dir="ltr" placeholder="على كام شهر" /></div>
            <div class="d-q-actions">
                <button type="button" class="d-btn is-primary" data-action="q-plan-save">تابعه معايا</button>
                <button type="button" class="d-link is-quiet" data-action="q-close">مش دلوقتي</button>
            </div>
        </div>`;
    }
    return '';
}

/* -------------------------------- assets ---------------------------------- */
function assetYield(a) {
    if (a.monthly > 0) {
        const annual = a.monthly * 12;
        return { annual, monthly: a.monthly, rate: a.value > 0 ? (annual / a.value) * 100 : null };
    }
    if (a.rate > 0 && a.value > 0) {
        const annual = Math.round((a.value * a.rate) / 100);
        return { annual, monthly: Math.round(annual / 12), rate: a.rate };
    }
    return null;
}

function assetsScreen() {
    const total = state.assets.reduce((s, a) => s + a.value, 0);
    const monthly = state.assets.reduce((s, a) => s + (assetYield(a)?.monthly || 0), 0);
    const rows = state.assets.map(a => {
        const y = assetYield(a);
        const k = assetKindOf(a.kind);
        return `<div class="d-asset">
            <div class="d-asset-head"><span class="d-asset-name">${k.emoji} ${esc(a.name)}</span><span class="d-asset-value">${a.value > 0 ? `<span dir="ltr">${fmt(a.value)}</span>` : 'قيمته مش معروفة'}</span></div>
            <div class="d-asset-meta">${a.grams > 0 ? `<span dir="ltr">${a.grams}</span> جرام · ` : ''}«${esc(a.note || a.name)}»</div>
            ${y ? `<span class="d-asset-yield">عائد <span dir="ltr">${fmt(y.monthly)}</span> في الشهر${y.rate != null ? ` · <span dir="ltr">${pct(y.rate)}</span> في السنة` : ''}</span>` : ''}
            <div class="d-asset-actions">
                <button type="button" class="d-link" data-action="asset-value" data-id="${a.id}">${a.value > 0 ? 'عدّل القيمة' : 'حدد القيمة'}</button>
                <button type="button" class="d-link is-quiet" data-action="asset-del" data-id="${a.id}">امسح</button>
            </div>
        </div>`;
    }).join('');

    return `
        <div class="d-kpis">
            <div class="d-kpi"><span class="d-kpi-label">قيمة الأصول</span><span class="d-kpi-value"><span dir="ltr">${fmt(total)}</span> <span class="d-cur">${esc(state.prefs.currency)}</span></span></div>
            <div class="d-kpi"><span class="d-kpi-label">عائد شهري متوقع</span><span class="d-kpi-value is-in"><span dir="ltr">${fmt(monthly)}</span> <span class="d-cur">${esc(state.prefs.currency)}</span></span></div>
        </div>
        <section class="d-composer">
            <div class="d-say">
                <textarea id="asset-say" class="d-say-input" rows="2" placeholder="اكتب أصل: «شقة بإيجار 3000»، «وديعة 50 ألف بفايدة 20%»، «دهب 50 جرام»">${esc(ui.assetText)}</textarea>
            </div>
            <button type="button" class="d-btn is-primary is-wide" data-action="add-asset">ضيف الأصل</button>
        </section>
        <div class="d-card">${rows || `<div class="d-empty"><p class="d-empty-title">لسه مفيش أصول</p><p class="d-empty-hint">اكتب أي حاجة تملكها: شقة بتأجرها، وديعة بفايدة، دهب، عربية، أو كاش. وأنا أحسب عائدها.</p></div>`}</div>`;
}

/* --------------------------------- plans ---------------------------------- */
function plansScreen() {
    const month = todayISO().slice(0, 7);

/* ------------------------------- vocabulary -------------------------------- */
const OUT_CATS = [
    { id: 'food', label: 'أكل وشرب', emoji: '🍽️', bucket: 'living' },
    { id: 'transport', label: 'مواصلات', emoji: '🚌', bucket: 'living' },
    { id: 'study', label: 'دروس وكتب', emoji: '📚', bucket: 'living' },
    { id: 'clothes', label: 'ملابس', emoji: '👕', bucket: 'living' },
    { id: 'health', label: 'صحة', emoji: '🩺', bucket: 'living' },
    { id: 'fun', label: 'ترفيه وخرج', emoji: '🎮', bucket: 'living' },
    { id: 'home', label: 'بيت وفواتير', emoji: '🏠', bucket: 'living' },
    { id: 'give', label: 'هدايا وصدقة', emoji: '🎁', bucket: 'living' },
    { id: 'debt', label: 'سداد ديون', emoji: '🧾', bucket: 'debt' },
    { id: 'other', label: 'أخرى', emoji: '➕', bucket: 'living' },
];
const IN_CATS = [
    { id: 'work', label: 'شغل', emoji: '🧰', bucket: 'living' },
    { id: 'pocket', label: 'مصروف جيب', emoji: '💵', bucket: 'living' },
    { id: 'return', label: 'عائد وأرباح', emoji: '📈', bucket: 'living' },
    { id: 'gift-in', label: 'هدية', emoji: '🎀', bucket: 'living' },
    { id: 'other-in', label: 'أخرى', emoji: '➕', bucket: 'living' },
];
const ALL_CATS = [...OUT_CATS, ...IN_CATS];
const catOf = id => ALL_CATS.find(c => c.id === id) || { id, label: 'أخرى', emoji: '➕', bucket: 'living' };

const ASSET_KINDS = {
    property: { label: 'عقار', emoji: '🏠' },
    gold: { label: 'دهب', emoji: '🥇' },
    deposit: { label: 'وديعة أو شهادة', emoji: '🏦' },
    stocks: { label: 'أسهم', emoji: '📈' },
    vehicle: { label: 'عربية', emoji: '🚗' },
    cash: { label: 'كاش', emoji: '💵' },
};
const assetKindOf = k => ASSET_KINDS[k] || { label: 'أصل', emoji: '📦' };

const TABS = [
    { id: 'home', label: 'الدفتر' },
    { id: 'assets', label: 'أصول' },
    { id: 'plans', label: 'التزامات' },
    { id: 'analysis', label: 'تحليل' },
    { id: 'settings', label: 'إعدادات' },
];

/* --------------------------------- state ---------------------------------- */
const KEY = 'daftar.v1';
const DEFAULT_STATE = {
    v: 1,
    txs: [],
    assets: [],
    plans: [],
    prefs: { currency: 'ج.م', theme: 'light', budgets: {}, goal: { amount: 0, date: '' }, remindAt: '21:00', hidden: [] },
};

let state = loadState();
let ui = {
    tab: 'home',
    text: '',
    kind: null,
    cat: null,
    amount: null,
    edit: null,
    q: null,
    hint: '',
    listening: false,
    filter: { kind: 'all', month: 'cur', cat: 'all' },
    toast: null,
    assetText: '',
};

function loadState() {
    try {
        const raw = localStorage.getItem(KEY);
        if (!raw) return structuredClone(DEFAULT_STATE);
        const parsed = JSON.parse(raw);
        return {
            ...structuredClone(DEFAULT_STATE),
            ...parsed,
            txs: Array.isArray(parsed.txs) ? parsed.txs.filter(t => t && typeof t.a === 'number' && typeof t.d === 'string') : [],
            assets: Array.isArray(parsed.assets) ? parsed.assets : [],
            plans: Array.isArray(parsed.plans) ? parsed.plans : [],
            prefs: { ...DEFAULT_STATE.prefs, ...(parsed.prefs || {}) },
        };
    } catch (e) {
        return structuredClone(DEFAULT_STATE);
    }
}

let storageWarn = '';
function save() {
    try {
        localStorage.setItem(KEY, JSON.stringify(state));
        storageWarn = '';
    } catch (e) {
        storageWarn = 'مش قادر أحفظ على الجهاز (المساحة اتملت أو المتصفح مانع التخزين). اعمل نسخة احتياطية دلوقتي.';
    }
}

/* -------------------------------- helpers --------------------------------- */
const AR = '٠١٢٣٤٥٦٧٨٩';
const FA = '۰۱۲۳۴۵۶۷۸۹';
const latin = s => String(s).replace(/[٠-٩]/g, d => String(AR.indexOf(d))).replace(/[۰-۹]/g, d => String(FA.indexOf(d)));
const num = s => {
    const v = Number(latin(s).replace(/[^\d.]/g, ''));
    return Number.isFinite(v) ? v : 0;
};
const piastres = v => Math.round(v * 100);
const fmt = p => (p / 100).toLocaleString('en-US', { minimumFractionDigits: Math.abs(p % 100) > 0 ? 2 : 0, maximumFractionDigits: 2 });
const money = p => `${fmt(p)} ${state.prefs.currency}`;
const todayISO = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const monthOf = d => d.slice(0, 7);
const MONTH_FMT = new Intl.DateTimeFormat('ar-EG-u-nu-latn', { month: 'long', year: 'numeric' });
const DAY_FMT = new Intl.DateTimeFormat('ar-EG-u-nu-latn', { weekday: 'long', day: 'numeric', month: 'long' });
const monthLabel = m => MONTH_FMT.format(new Date(`${m}-01T12:00:00`));
const dayLabel = d => DAY_FMT.format(new Date(`${d}T12:00:00`));
const pct = v => `${Math.abs(v % 1) > 0.05 ? v.toFixed(1) : Math.round(v)}%`;
const amt = p => `<span dir="ltr">${fmt(p)}</span>`;
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = p => `${p}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
const shiftMonth = (m, delta) => {
    const [y, mm] = m.split('-').map(Number);
    const d = new Date(y, mm - 1 + delta, 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};
const daysInMonth = m => {
    const [y, mm] = m.split('-').map(Number);
    return new Date(y, mm, 0).getDate();
};
function haptic(ms = 12) {
    try { navigator.vibrate && navigator.vibrate(ms); } catch (e) { /* not supported */ }
}

const INSTALLMENT_HINT = ['قسط', 'اقساط', 'تقسيط'];
const RECURRING_HINT = ['اشتراك', 'كل شهر', 'شهري', 'شهريه', 'ايجار', 'باقه'];
const planKindOf = text => {
    const s = normalize(text);
    if (INSTALLMENT_HINT.some(w => s.includes(normalize(w)))) return 'installment';
    if (RECURRING_HINT.some(w => s.includes(normalize(w)))) return 'recurring';
    return null;
};
function planFor(text, plans) {
    const s = normalize(text);
    for (const p of plans) {
        if (p.done) continue;
        const words = normalize(p.n).split(' ').filter(w => w.length > 2);
        if (words.length && words.every(w => s.includes(w))) return p;
    }
    return null;
}


/* --------------------------------- icons ---------------------------------- */
const ICON_PATHS = {
    food: 'M4 3v7a2 2 0 0 0 2 2h0a2 2 0 0 0 2-2V3M6 12v9M16 3c-1.5 1-2 2.5-2 5s.5 4 2 5v8',
    transport: 'M5 17h14M7 17v2M17 17v2M4 13l1.5-5A2 2 0 0 1 7.4 6.5h9.2a2 2 0 0 1 1.9 1.5L20 13v4H4zM7 13h.01M17 13h.01',
    study: 'M4 5.5A2.5 2.5 0 0 1 6.5 3H19v15H6.5A2.5 2.5 0 0 0 4 20.5zM8 7h7M8 11h5',
    clothes: 'M9 4 4 7l2 3 2-1v11h8V9l2 1 2-3-5-3-2 2h-2z',
    health: 'M12 20s-7-4.5-7-9a4 4 0 0 1 7-2.6A4 4 0 0 1 19 11c0 4.5-7 9-7 9z',
    fun: 'M7 8h10a4 4 0 0 1 4 4v3a3 3 0 0 1-5.2 2L14 16h-4l-1.8 1A3 3 0 0 1 3 15v-3a4 4 0 0 1 4-4zM8 12v2M7 13h2M16 12h.01M18 14h.01',
    home: 'M4 11 12 4l8 7v8a1 1 0 0 1-1 1h-5v-6H10v6H5a1 1 0 0 1-1-1z',
    give: 'M4 10h16v9a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1zM3 7h18v3H3zM12 7v13M12 7S9.5 7 8.5 6A2 2 0 1 1 11 4M12 7s2.5 0 3.5-1A2 2 0 1 0 13 4',
    debt: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6M9 16h3',
    other: 'M12 5v14M5 12h14',
    work: 'M4 8h16v11a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1zM9 8V6a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M4 13h16',
    pocket: 'M3 8h18v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1zM3 8l2-4h14l2 4M16 13h2',
    return: 'M4 18V9m0 0 4 4M4 9l4-4M12 6h5a3 3 0 0 1 3 3v6a3 3 0 0 1-3 3h-2',
    'gift-in': 'M4 10h16v9a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1zM3 7h18v3H3zM12 7v13M12 7S9.5 7 8.5 6A2 2 0 1 1 11 4M12 7s2.5 0 3.5-1A2 2 0 1 0 13 4',
    'other-in': 'M12 5v14M5 12h14',
    property: 'M4 11 12 4l8 7v8a1 1 0 0 1-1 1h-5v-6H10v6H5a1 1 0 0 1-1-1z',
    gold: 'M12 3 4 9l8 12 8-12zM4 9h16M9 9l3 12M15 9l-3 12',
    deposit: 'M3 10 12 4l9 6M5 10v9M19 10v9M9 19v-6M15 19v-6M3 19h18',
    stocks: 'M4 16l5-5 3 3 7-8M15 6h5v5',
    vehicle: 'M5 17h14M7 17v2M17 17v2M4 13l1.5-5A2 2 0 0 1 7.4 6.5h9.2a2 2 0 0 1 1.9 1.5L20 13v4H4zM7 13h.01M17 13h.01',
    cash: 'M3 8h18v8H3zM7 12h.01M12 10.5A1.5 1.5 0 1 0 12 13.5 1.5 1.5 0 0 0 12 10.5M17 12h.01',
    mic: 'M12 4a2.5 2.5 0 0 1 2.5 2.5v5a2.5 2.5 0 0 1-5 0v-5A2.5 2.5 0 0 1 12 4zM6.5 11a5.5 5.5 0 0 0 11 0M12 16.5V20M9 20h6',
    chevron: 'M9 6l6 6-6 6',
    check: 'M5 13l4 4L19 7',
    close: 'M6 6l12 12M18 6 6 18',
    wallet: 'M4 7h13a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM4 7V6a2 2 0 0 1 2-2h9M16 12h.01',
};
function icon(name, size = 18) {
    const d = ICON_PATHS[name] || ICON_PATHS.other;
    return `<svg class="d-ico" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
}

/* ------------------------------- rendering -------------------------------- */
const $ = sel => document.querySelector(sel);
const esc4 = v => esc(v);

function renderAll() {
    document.documentElement.dataset.theme = state.prefs.theme === 'dark' ? 'dark' : 'light';
    $('#head-sub').textContent = monthLabel(todayISO().slice(0, 7));
    renderSummary();
    renderTabs();
    renderScreen();
    renderBanner();
    renderToast();
}

const counted = new Map();
function countTo(el, value) {
    if (!el) return;
    const key = el.dataset.k;
    const from = counted.get(key) ?? 0;
    counted.set(key, value);
    if (Math.abs(value - from) < 100) { el.textContent = fmt(value); return; }
    const start = performance.now();
    const dur = 520;
    const step = now => {
        const t = Math.min(1, (now - start) / dur);
        const eased = 1 - Math.pow(1 - t, 3);
        el.textContent = fmt(Math.round(from + (value - from) * eased));
        if (t < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
}

function renderSummary() {
    const month = todayISO().slice(0, 7);
    const inMonth = state.txs.filter(t => monthOf(t.d) === month);
    const income = inMonth.filter(t => t.k === 'in').reduce((s, t) => s + t.a, 0);
    const expense = inMonth.filter(t => t.k === 'out').reduce((s, t) => s + t.a, 0);
    const due = state.plans.filter(p => !p.done).reduce((s, p) => s + p.monthly, 0);
    $('#summary').innerHTML = `
        <div class="d-home-sum">
            <div class="d-home-sum-item"><span>دخل الشهر</span><span class="d-money"><span dir="ltr" data-k="in">${fmt(income)}</span><span class="d-cur">${esc(state.prefs.currency)}</span></span></div>
            <div class="d-home-sum-item"><span>مصروف الشهر</span><span class="d-money"><span dir="ltr" data-k="out">${fmt(expense)}</span><span class="d-cur">${esc(state.prefs.currency)}</span></span></div>
            <div class="d-home-sum-item is-net"><span>الفرق</span><span class="d-money"><span dir="ltr" data-k="net">${fmt(income - expense)}</span><span class="d-cur">${esc(state.prefs.currency)}</span></span></div>
            <div class="d-home-sum-item is-due"><span>التزامات الشهر</span><span class="d-money"><span dir="ltr" data-k="due">${fmt(due)}</span><span class="d-cur">${esc(state.prefs.currency)}</span></span></div>
        </div>`;
    countTo(document.querySelector('[data-k="in"]'), income);
    countTo(document.querySelector('[data-k="out"]'), expense);
    countTo(document.querySelector('[data-k="net"]'), income - expense);
    countTo(document.querySelector('[data-k="due"]'), due);
}

function renderTabs() {
    const i = Math.max(0, TABS.findIndex(t => t.id === ui.tab));
    $('#tabs').innerHTML = `<span class="d-tab-ind" style="transform:translateX(-${i * 100}%)" aria-hidden="true"></span>` + TABS.map(t => `
        <button type="button" class="d-tab" data-action="tab" data-tab="${t.id}" aria-current="${ui.tab === t.id ? 'page' : 'false'}">${t.label}</button>`).join('');
}

function renderBanner() {
    const el = $('#banner');
    const parts = [];
    if (storageWarn) parts.push(`<div class="d-remind" role="status"><span>${esc(storageWarn)}</span></div>`);
    const month = todayISO().slice(0, 7);
    const loggedToday = state.txs.some(t => t.d === todayISO());
    const now = new Date();
    const nowHM = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    if (!loggedToday && nowHM >= state.prefs.remindAt) {
        parts.push(`<div class="d-remind" role="status"><span>لسه مسجلتش حركة النهاردة.</span><button type="button" class="d-link" data-action="tab" data-tab="home">سجّل</button></div>`);
    }
    el.innerHTML = parts.join('');
}

let toastTimer = null;
function toast(msg, undoFn) {
    ui.toast = { msg, undoFn };
    renderToast();
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { ui.toast = null; renderToast(); }, 5000);
}
function renderToast() {
    let el = $('#toast');
    if (!ui.toast) { if (el) el.remove(); return; }
    if (!el) {
        el = document.createElement('div');
        el.id = 'toast';
        el.className = 'd-toast';
        document.body.appendChild(el);
    }
    el.innerHTML = `<span>${esc(ui.toast.msg)}</span>${ui.toast.undoFn ? '<button type="button" data-action="undo">تراجع</button>' : ''}`;
}

function renderScreen() {
    const map = { home: homeScreen, assets: assetsScreen, plans: plansScreen, analysis: analysisScreen, settings: settingsScreen };
    $('#screen').innerHTML = (map[ui.tab] || homeScreen)();
    if (ui.tab === 'home') renderParse();
}

/* --------------------------------- home ----------------------------------- */
function homeScreen() {
    const p = parseEntry(ui.text, todayISO());
    const kind = ui.kind || p.kind;
    return `
    <section class="d-composer">
        <div class="d-ledger-pick" role="group" aria-label="الدفتر">
            <button type="button" class="d-ledger-btn ${kind === 'out' ? 'is-active' : ''}" data-action="kind" data-kind="out">دفتر المصروفات</button>
            <button type="button" class="d-ledger-btn ${kind === 'in' ? 'is-active is-in' : ''}" data-action="kind" data-kind="in">دفتر الإيرادات</button>
        </div>
        <div class="d-say">
            <textarea id="say" class="d-say-input" rows="2" placeholder="اكتب أو اتكلم… «صرفت 50 جنيه أكل»" aria-label="جملتك">${esc(ui.text)}</textarea>
            <button type="button" class="d-mic ${ui.listening ? 'is-live' : ''}" data-action="mic" aria-label="اتكلم">${icon('mic', 20)}</button>
        </div>
        <div id="parse" class="d-parse"></div>
        <div id="qslot">${ui.q ? questionCard() : ''}</div>
        ${ui.hint ? `<p class="d-hint" role="status">${esc(ui.hint)}</p>` : ''}
        <button type="button" class="d-btn is-primary is-wide" data-action="save">${ui.edit ? 'احفظ التعديل' : assetIntent(ui.text) ? 'ضيف الأصل' : kind === 'in' ? 'سجّل الدخل' : 'سجّل المصروف'}</button>
        ${ui.edit ? `<button type="button" class="d-btn is-danger is-wide" data-action="del-editing">امسح الحركة</button>` : ''}
    </section>
    <div id="ledger">${ledgerHtml()}</div>`;
}

function renderParse() {
    const slot = $('#parse');
    if (!slot) return;
    if (!ui.text.trim()) { slot.innerHTML = `<p class="d-composer-hint">اكتب أو اتكلم بجملتك: «قبضت 300 من الشغل»، «صرفت 50 جنيه أكل»، «شقة بإيجار 3000 في الشهر».</p>`; return; }
    if (assetIntent(ui.text)) {
        const a = parseAsset(ui.text);
        const k = assetKindOf(a.kind);
        slot.innerHTML = `
            <span class="d-parse-label">أصل:</span>
            <span class="d-pchip">${icon(a.kind)} ${esc(k.label)}</span>
            ${a.value > 0 ? `<span class="d-pchip">${fmt(piastres(a.value))} ${esc(state.prefs.currency)}</span>` : ''}
            ${a.monthly > 0 ? `<span class="d-pchip">إيجار ${fmt(piastres(a.monthly))} / شهر</span>` : ''}
            ${a.rate > 0 ? `<span class="d-pchip">فايدة ${a.rate}%</span>` : ''}
            ${a.grams > 0 ? `<span class="d-pchip">${a.grams} جرام</span>` : ''}`;
        return;
    }
    const p = parseEntry(ui.text, todayISO());
    const kind = ui.kind || p.kind;
    const cat = ui.cat || p.cat;
    const amount = ui.amount != null ? ui.amount : piastres(p.amount);
    slot.innerHTML = `
        <span class="d-parse-label">فهمت:</span>
        <span class="d-pchip">${kind === 'in' ? 'دخل' : 'مصروف'}</span>
        <button type="button" class="d-pchip" data-action="amount-chip">${amount > 0 ? `${fmt(amount)} ${esc(state.prefs.currency)}` : 'مبلغ؟'}</button>
        <button type="button" class="d-pchip" data-action="cat-chip">${icon(cat)} ${esc(catOf(cat).label)}</button>
        ${p.dateFrom === 'word' ? `<span class="d-pchip is-quiet">${p.date === todayISO() ? 'النهاردة' : esc(dayLabel(p.date))}</span>` : ''}
        ${ui.catOpen ? `<div class="d-chips-row is-tight">${(kind === 'out' ? OUT_CATS : IN_CATS).filter(c => !state.prefs.hidden.includes(c.id)).map(c => `<button type="button" class="d-chip" data-action="pick-cat" data-cat="${c.id}" data-active="${cat === c.id ? '1' : '0'}">${icon(c.id)} ${c.label}</button>`).join('')}</div>` : ''}
        ${ui.amountOpen ? `<div class="d-inline"><input class="d-input" id="amount-input" inputmode="decimal" dir="ltr" placeholder="المبلغ" value="${amount > 0 ? amount / 100 : ''}" /><button type="button" class="d-link" data-action="amount-done">تم</button></div>` : ''}`;
    if (ui.amountOpen) $('#amount-input')?.focus();
}

function ledgerHtml() {
    const month = ui.filter.month === 'all' ? 'all' : todayISO().slice(0, 7);
    let rows = state.txs.slice();
    if (month !== 'all') rows = rows.filter(t => monthOf(t.d) === month);
    if (ui.filter.kind !== 'all') rows = rows.filter(t => t.k === ui.filter.kind);
    if (ui.filter.cat !== 'all') rows = rows.filter(t => t.c === ui.filter.cat);
    rows.sort((a, b) => (a.d === b.d ? b.s - a.s : a.d < b.d ? 1 : -1));
    const cats = [...new Set(rows.map(t => t.c))];
    const totalIn = rows.filter(t => t.k === 'in').reduce((s, t) => s + t.a, 0);
    const totalOut = rows.filter(t => t.k === 'out').reduce((s, t) => s + t.a, 0);

    const groups = new Map();
    for (const t of rows) {
        if (!groups.has(t.d)) groups.set(t.d, []);
        groups.get(t.d).push(t);
    }

    const body = rows.length === 0
        ? `<div class="d-empty"><span class="d-empty-ico">${icon('wallet', 26)}</span><p class="d-empty-title">${state.txs.length ? 'مفيش حركات بالفلتر ده' : 'لسه مفيش حركة'}</p><p class="d-empty-hint">${state.txs.length ? 'غيّر الفلتر أو سجّل حركة جديدة.' : 'اكتب جملة واحدة فوق وخلاص. مش محتاج تختار حاجة.'}</p></div>`
        : [...groups.entries()].map(([d, list]) => {
            const net = list.reduce((s, t) => s + (t.k === 'in' ? t.a : -t.a), 0);
            return `<div class="d-daygroup">
                <div class="d-dayhead"><span>${esc(dayLabel(d))}</span><span class="${net >= 0 ? 'is-in' : 'is-out'}"><span dir="ltr">${net >= 0 ? '+' : '−'}${fmt(Math.abs(net))}</span></span></div>
                <ul class="d-list">${list.map(t => `
                    <li class="d-item" data-action="edit" data-id="${t.id}">
                        <span class="d-item-emoji">${icon(t.c)}</span>
                        <span class="d-item-main">
                            <span class="d-item-name">${esc(catOf(t.c).label)}${t.plan ? '<span class="d-badge">التزام</span>' : ''}</span>
                            ${t.n ? `<span class="d-item-sub">«${esc(t.n)}»</span>` : ''}
                        </span>
                        <span class="d-item-amt ${t.k === 'in' ? 'is-in' : 'is-out'}"><span dir="ltr">${t.k === 'in' ? '+' : '−'}${fmt(t.a)}</span></span>
                        <button type="button" class="d-icon-btn" data-action="del" data-id="${t.id}" aria-label="حذف">${icon('close', 15)}</button>
                    </li>`).join('')}</ul>
            </div>`;
        }).join('');

    return `
        <div class="d-chips-row is-ledgers">
            <button type="button" class="d-chip" data-action="filter-kind" data-kind="all" data-active="${ui.filter.kind === 'all' ? '1' : '0'}">الكل</button>
            <button type="button" class="d-chip" data-action="filter-kind" data-kind="out" data-active="${ui.filter.kind === 'out' ? '1' : '0'}">مصروفات</button>
            <button type="button" class="d-chip" data-action="filter-kind" data-kind="in" data-active="${ui.filter.kind === 'in' ? '1' : '0'}">إيرادات</button>
            <button type="button" class="d-chip" data-action="filter-month" data-month="${ui.filter.month === 'all' ? 'cur' : 'all'}" data-active="${ui.filter.month === 'all' ? '1' : '0'}">${ui.filter.month === 'all' ? 'كل الشهور' : 'الشهر ده'}</button>
        </div>
        ${cats.length > 1 ? `<div class="d-chips-row"><button type="button" class="d-chip" data-action="filter-cat" data-cat="all" data-active="${ui.filter.cat === 'all' ? '1' : '0'}">كل التصنيفات</button>${cats.map(c => `<button type="button" class="d-chip" data-action="filter-cat" data-cat="${c}" data-active="${ui.filter.cat === c ? '1' : '0'}">${icon(c.id)} ${c.label}</button>`).join('')}</div>` : ''}
        <div class="d-sumline"><span>دخل ${fmt(totalIn)}</span><span>مصروف ${fmt(totalOut)}</span><span>${rows.length} حركة</span></div>
        ${body}`;
}

/* ------------------------------ question card ------------------------------ */
function questionCard() {
    const q = ui.q;
    if (!q) return '';
    if (q.type === 'amount') {
        return `<div class="d-q">
            <p class="d-q-title">الجملة دي محتاجة مبلغ</p>
            <p class="d-q-hint">«${esc(q.text)}» — كام؟</p>
            <div class="d-inline"><input class="d-input" id="q-amount" inputmode="decimal" dir="ltr" placeholder="المبلغ" autofocus /><button type="button" class="d-link" data-action="q-amount-save">سجّل</button></div>
            <div class="d-q-actions"><button type="button" class="d-link is-quiet" data-action="q-close">سيبها</button></div>
        </div>`;
    }
    if (q.type === 'assetValue') {
        const a = state.assets.find(x => x.id === q.id);
        return `<div class="d-q">
            <p class="d-q-title">${esc(a ? a.name : 'الأصل')} قيمته كام؟</p>
            <p class="d-q-hint">عشان أحسب العائد ونصيبه من ثروتك. لو مش عارف، سيبه وأنا أفكرك بعدين.</p>
            <div class="d-inline"><input class="d-input" id="q-value" inputmode="decimal" dir="ltr" placeholder="القيمة بالجنيه" autofocus /><button type="button" class="d-link" data-action="q-asset-value">احفظ</button></div>
            <div class="d-q-actions"><button type="button" class="d-link is-quiet" data-action="q-close">مش عارف دلوقتي</button></div>
        </div>`;
    }
    if (q.type === 'tenth') {
        return `<div class="d-q">
            <p class="d-q-title">الدخل ده عليه عُشر</p>
            <p class="d-q-hint">حجزت <span dir="ltr">${fmt(Math.round(q.amount * 0.1))}</span> ${esc(state.prefs.currency)} لنفسك قبل ما تصرفه؟</p>
            <div class="d-q-actions">
                <button type="button" class="d-btn is-primary" data-action="tenth" data-yes="1">أيوه، حجزته</button>
                <button type="button" class="d-link is-quiet" data-action="tenth" data-yes="0">لسه</button>
            </div>
        </div>`;
    }
    if (q.type === 'plan') {
        return `<div class="d-q">
            <p class="d-q-title">ده التزام متكرر — أتابعه معاك؟</p>
            <p class="d-q-hint">«${esc(q.text)}» · سجلت <span dir="ltr">${fmt(q.amount)}</span> ${esc(state.prefs.currency)}. عشان أحسبه في كل شهر:</p>
            <div class="d-inline"><input class="d-input" id="q-remaining" inputmode="decimal" dir="ltr" placeholder="فاضل كام" /><input class="d-input" id="q-months" inputmode="numeric" dir="ltr" placeholder="على كام شهر" /></div>
            <div class="d-q-actions">
                <button type="button" class="d-btn is-primary" data-action="q-plan-save">تابعه معايا</button>
                <button type="button" class="d-link is-quiet" data-action="q-close">مش دلوقتي</button>
            </div>
        </div>`;
    }
    return '';
}

/* -------------------------------- assets ---------------------------------- */
function assetYield(a) {
    if (a.monthly > 0) {
        const annual = a.monthly * 12;
        return { annual, monthly: a.monthly, rate: a.value > 0 ? (annual / a.value) * 100 : null };
    }
    if (a.rate > 0 && a.value > 0) {
        const annual = Math.round((a.value * a.rate) / 100);
        return { annual, monthly: Math.round(annual / 12), rate: a.rate };
    }
    return null;
}

function assetsScreen() {
    const total = state.assets.reduce((s, a) => s + a.value, 0);
    const monthly = state.assets.reduce((s, a) => s + (assetYield(a)?.monthly || 0), 0);
    const rows = state.assets.map(a => {
        const y = assetYield(a);
        const k = assetKindOf(a.kind);
        return `<div class="d-asset">
            <div class="d-asset-head"><span class="d-asset-name">${icon(a.kind)} ${esc(a.name)}</span><span class="d-asset-value">${a.value > 0 ? `<span dir="ltr">${fmt(a.value)}</span>` : 'قيمته مش معروفة'}</span></div>
            <div class="d-asset-meta">${a.grams > 0 ? `<span dir="ltr">${a.grams}</span> جرام · ` : ''}«${esc(a.note || a.name)}»</div>
            ${y ? `<span class="d-asset-yield">عائد <span dir="ltr">${fmt(y.monthly)}</span> في الشهر${y.rate != null ? ` · <span dir="ltr">${pct(y.rate)}</span> في السنة` : ''}</span>` : ''}
            <div class="d-asset-actions">
                <button type="button" class="d-link" data-action="asset-value" data-id="${a.id}">${a.value > 0 ? 'عدّل القيمة' : 'حدد القيمة'}</button>
                <button type="button" class="d-link is-quiet" data-action="asset-del" data-id="${a.id}">امسح</button>
            </div>
        </div>`;
    }).join('');

    return `
        <div class="d-kpis">
            <div class="d-kpi"><span class="d-kpi-label">قيمة الأصول</span><span class="d-kpi-value"><span dir="ltr">${fmt(total)}</span> <span class="d-cur">${esc(state.prefs.currency)}</span></span></div>
            <div class="d-kpi"><span class="d-kpi-label">عائد شهري متوقع</span><span class="d-kpi-value is-in"><span dir="ltr">${fmt(monthly)}</span> <span class="d-cur">${esc(state.prefs.currency)}</span></span></div>
        </div>
        <section class="d-composer">
            <div class="d-say">
                <textarea id="asset-say" class="d-say-input" rows="2" placeholder="اكتب أصل: «شقة بإيجار 3000»، «وديعة 50 ألف بفايدة 20%»، «دهب 50 جرام»">${esc(ui.assetText)}</textarea>
            </div>
            <button type="button" class="d-btn is-primary is-wide" data-action="add-asset">ضيف الأصل</button>
        </section>
        <div class="d-card">${rows || `<div class="d-empty"><span class="d-empty-ico">${icon('wallet', 26)}</span><p class="d-empty-title">لسه مفيش أصول</p><p class="d-empty-hint">اكتب أي حاجة تملكها: شقة بتأجرها، وديعة بفايدة، دهب، عربية، أو كاش. وأنا أحسب عائدها.</p></div>`}</div>`;
}

/* --------------------------------- plans ---------------------------------- */
function plansScreen() {
    const month = todayISO().slice(0, 7);
    const active = state.plans.filter(p => !p.done);
    const monthly = active.reduce((s, p) => s + p.monthly, 0);
    const due = active.filter(p => p.next <= month);
    const list = active.map(p => {
        const done = p.kind === 'installment' ? Math.max(0, 1 - p.remaining / Math.max(1, p.remaining + p.monthly * p.monthsLeft)) : 0;
        return `<li class="d-plan">
            <div class="d-plan-head"><span class="d-plan-name">${esc(p.n)}</span><span class="d-plan-amount"><span dir="ltr">${fmt(p.monthly)}</span> / شهر</span></div>
            <div class="d-plan-meta">${p.kind === 'installment' ? `فاضل ${fmt(p.remaining)} · ${p.monthsLeft} شهر` : 'متكرر كل شهر'}${p.next <= month ? '<span class="d-badge is-due">مستحق الشهر ده</span>' : ''}</div>
            ${p.kind === 'installment' ? `<div class="d-bar"><span class="d-bar-fill is-good" style="width:${Math.max(2, Math.min(100, done * 100))}%"></span></div>` : ''}
            <div class="d-plan-actions">
                <button type="button" class="d-btn is-primary" data-action="plan-pay" data-id="${p.id}">${p.kind === 'installment' ? 'دفعت قسط الشهر' : 'دفعت الشهر ده'}</button>
                <button type="button" class="d-link is-quiet" data-action="plan-del" data-id="${p.id}">شيله</button>
            </div>
        </li>`;
    }).join('');

    return `
        <div class="d-plan-hero"><span class="d-plan-hero-label">التزاماتك الشهرية</span><span class="d-plan-hero-value"><span dir="ltr">${fmt(monthly)}</span> ${esc(state.prefs.currency)}</span><span class="d-muted">${active.length ? `${active.length} التزام${due.length ? ` · ${due.length} مستحق الشهر ده` : ''}` : 'لسه مفيش التزامات'}</span></div>
        ${active.length ? `<ul class="d-plans">${list}</ul>` : `<div class="d-empty"><span class="d-empty-ico">${icon('wallet', 26)}</span><p class="d-empty-title">مفيش التزامات لسه</p><p class="d-empty-hint">اكتب في الدفتر حاجة زي «صرفت قسط الموبايل» أو «اشتراك النت ٢٠٠ في الشهر» وأنا أسألك وأتابعها.</p><button type="button" class="d-btn" data-action="tab" data-tab="home">اكتب في الدفتر</button></div>`}`;
}

/* -------------------------------- analysis -------------------------------- */
function analysisScreen() {
    const month = todayISO().slice(0, 7);
    const inMonth = state.txs.filter(t => monthOf(t.d) === month);
    const income = inMonth.filter(t => t.k === 'in').reduce((s, t) => s + t.a, 0);
    const expense = inMonth.filter(t => t.k === 'out').reduce((s, t) => s + t.a, 0);
    const diff = income - expense;
    const byCat = new Map();
    for (const t of inMonth) if (t.k === 'out') byCat.set(t.c, (byCat.get(t.c) || 0) + t.a);
    const top = [...byCat.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
    const total = daysInMonth(month);
    const elapsed = Number(todayISO().slice(8, 10));
    const forecast = elapsed > 0 ? Math.round((expense / elapsed) * total) : 0;
    const living = inMonth.filter(t => t.k === 'out' && catOf(t.c).bucket === 'living').reduce((s, t) => s + t.a, 0);
    const debtPaid = inMonth.filter(t => t.k === 'out' && catOf(t.c).bucket === 'debt').reduce((s, t) => s + t.a, 0);
    const plansMonthly = state.plans.filter(p => !p.done).reduce((s, p) => s + p.monthly, 0);
    const goal = state.prefs.goal || { amount: 0, date: '' };
    const goalLeft = goal.amount > 0 ? Math.max(0, goal.amount - (state.assets.reduce((s, a) => s + a.value, 0))) : 0;
    const monthsToGoal = goal.date ? Math.max(1, Math.round((new Date(`${goal.date}T12:00:00`) - new Date()) / (1000 * 60 * 60 * 24 * 30.44))) : 0;

    const rules = [
        { label: '10% لنفسك', need: Math.round(income * 0.1), actual: inMonth.filter(t => t.t10).reduce((s, t) => s + Math.round(t.a * 0.1), 0) },
        { label: '70% معيشة', need: Math.round(income * 0.7), actual: living },
        { label: '20% سداد ديون', need: Math.round(income * 0.2), actual: debtPaid },
    ];

    const catRows = top.map(([id, v]) => `<div class="d-catrow"><div class="d-catrow-head"><span>${icon(id)} ${esc(catOf(id).label)}</span><span class="d-catrow-value"><span dir="ltr">${fmt(v)}</span> · <span dir="ltr">${Math.round((v / Math.max(1, expense)) * 100)}%</span></span></div><div class="d-bar"><span class="d-bar-fill is-plain" style="width:${Math.round((v / Math.max(1, top[0][1])) * 100)}%"></span></div></div>`).join('');

    const ruleRows = rules.map(r => {
        const delta = r.actual - r.need;
        return `<div class="d-catrow"><div class="d-catrow-head"><span>${r.label}</span><span class="d-catrow-value">مطلوب <span dir="ltr">${fmt(r.need)}</span> · الواقع <span dir="ltr">${fmt(r.actual)}</span></span></div><div class="d-bar"><span class="d-bar-fill ${delta >= 0 ? 'is-good' : 'is-bad'}" style="width:${Math.min(100, Math.round((r.actual / Math.max(1, r.need)) * 100))}%"></span></div><p class="d-muted">${delta >= 0 ? `زيادة <span dir="ltr">${fmt(delta)}</span>` : `ناقص <span dir="ltr">${fmt(-delta)}</span>`}</p></div>`;
    }).join('');

    const budgetRows = OUT_CATS.filter(c => !state.prefs.hidden.includes(c.id)).map(c => {
        const spent = byCat.get(c.id) || 0;
        const limit = state.prefs.budgets[c.id] || 0;
        const over = limit > 0 && spent > limit;
        return `<div class="d-catrow"><div class="d-catrow-head"><span>${icon(c.id)} ${c.label}</span><span class="d-catrow-value">${limit > 0 ? `<span dir="ltr">${fmt(spent)}</span> من <span dir="ltr">${fmt(limit)}</span>` : `<span dir="ltr">${fmt(spent)}</span> من غير حد`}</span></div>
            <div class="d-bar"><span class="d-bar-fill ${over ? 'is-bad' : 'is-good'}" style="width:${limit > 0 ? Math.min(100, Math.round((spent / limit) * 100)) : 0}%"></span></div>
            ${over ? `<p class="d-muted">عديت الحد بـ <span dir="ltr">${fmt(spent - limit)}</span></p>` : ''}
            <button type="button" class="d-link" data-action="budget" data-cat="${c.id}">${limit > 0 ? 'غيّر الحد' : 'حدد حد'}</button></div>`;
    }).join('');

    return `
        <div class="d-card">
            <div class="d-row"><span class="d-row-label">دخل الشهر</span><span class="d-row-value"><span dir="ltr">${fmt(income)}</span></span></div>
            <div class="d-row"><span class="d-row-label">مصروف الشهر</span><span class="d-row-value"><span dir="ltr">${fmt(expense)}</span></span></div>
            <div class="d-row"><span class="d-row-label">الفرق</span><span class="d-row-value"><span dir="ltr">${fmt(diff)}</span></span></div>
            <div class="d-row"><span class="d-row-label">متوقع تقفل الشهر على</span><span class="d-row-value"><span dir="ltr">${fmt(forecast)}</span></span></div>
            <div class="d-row"><span class="d-row-label">التزامات متتابعة</span><span class="d-row-value"><span dir="ltr">${fmt(plansMonthly)}</span></span></div>
            <p class="d-muted">${income > 0 ? `بمعدل صرف ${fmt(Math.round(expense / Math.max(1, elapsed)))} في اليوم، وفاضل ${total - elapsed} يوم.` : 'سجّل دخل الشهر عشان التوقع وقواعد بابل يبقوا أدق.'}</p>
        </div>
        <div class="d-card"><h2 class="d-sub">فلوسك راحت فين</h2>${catRows || '<p class="d-muted">مفيش مصاريف الشهر ده لسه.</p>'}</div>
        <div class="d-card"><h2 class="d-sub">قواعد بابل</h2>${ruleRows}</div>
        <div class="d-card"><h2 class="d-sub">ميزانية التصنيفات</h2>${budgetRows}</div>
        <div class="d-card"><h2 class="d-sub">هدف التحويش</h2>
            <div class="d-inline"><input class="d-input" id="goal-amount" inputmode="decimal" dir="ltr" placeholder="المبلغ" value="${goal.amount ? goal.amount / 100 : ''}" /><input class="d-input" id="goal-date" type="date" value="${goal.date || ''}" /></div>
            <button type="button" class="d-btn" data-action="goal-save">احفظ الهدف</button>
            ${goal.amount > 0 ? `<p class="d-muted">فاضل ${fmt(goalLeft)} ${esc(state.prefs.currency)}${monthsToGoal ? ` · محتاج ${fmt(Math.round(goalLeft / monthsToGoal))} في الشهر` : ''}</p>` : ''}
        </div>`;
}

/* -------------------------------- settings -------------------------------- */
function settingsScreen() {
    const s = state.prefs;
    return `
        <div class="d-card"><h2 class="d-sub">الشكل</h2>
            <div class="d-seg">
                <button type="button" class="${s.theme !== 'dark' ? 'is-active' : ''}" data-action="theme" data-theme="light">نهاري</button>
                <button type="button" class="${s.theme === 'dark' ? 'is-active' : ''}" data-action="theme" data-theme="dark">ليلي</button>
            </div>
        </div>
        <div class="d-card"><h2 class="d-sub">العملة</h2>
            <div class="d-inline"><input class="d-input" id="currency" value="${esc(s.currency)}" /><button type="button" class="d-link" data-action="currency">احفظ</button></div>
        </div>
        <div class="d-card"><h2 class="d-sub">تذكير التسجيل</h2>
            <div class="d-inline"><input class="d-input" id="remind" type="time" value="${esc(s.remindAt)}" /><button type="button" class="d-link" data-action="remind">احفظ</button></div>
            <p class="d-muted">بيظهر جوه الصفحة لما تفتحها بعد الوقت ده. صفحة ويب مش بتبعت إشعار وهي مقفولة.</p>
        </div>
        <div class="d-card"><h2 class="d-sub">نسخة احتياطية</h2>
            <p class="d-muted">انسخ النص ده واحفظه في أي مكان آمن. ده كل بياناتك.</p>
            <pre class="d-json">${esc(JSON.stringify(exportShape(), null, 2))}</pre>
            <button type="button" class="d-link" data-action="copy-backup">انسخ النسخة</button>
            <p class="d-sub">استيراد نسخة</p>
            <textarea class="d-json-input" id="import-text" rows="3" placeholder='{"app":"daftar","v":1,...}'></textarea>
            <button type="button" class="d-btn" data-action="import">استورد النسخة</button>
            <p id="import-msg" class="d-muted"></p>
        </div>
        <div class="d-card"><h2 class="d-sub">مسح البيانات</h2>
            <p class="d-muted">ده بيمسح كل الحركات والأصول والالتزامات من الجهاز.</p>
            <button type="button" class="d-btn is-danger" data-action="reset">امسح البيانات</button>
        </div>`;
}

function exportShape() {
    return {
        app: 'daftar',
        v: 1,
        exportedAt: new Date().toISOString(),
        txs: state.txs,
        assets: state.assets,
        plans: state.plans,
        prefs: state.prefs,
    };
}

/* -------------------------------- actions --------------------------------- */
function commitTx(input) {
    const seq = state.txs.reduce((m, t) => Math.max(m, t.s || 0), 0) + 1;
    const tx = { id: uid('tx'), s: seq, d: input.d, k: input.k, a: input.a, c: input.c, n: input.n || undefined, plan: input.plan };
    if (input.id) {
        const i = state.txs.findIndex(t => t.id === input.id);
        if (i >= 0) state.txs[i] = { ...state.txs[i], ...tx, id: input.id, s: state.txs[i].s };
    } else {
        state.txs.push(tx);
    }
    save();
    return tx;
}

function resetComposer() {
    ui.text = '';
    ui.kind = null;
    ui.cat = null;
    ui.amount = null;
    ui.hint = '';
    ui.amountOpen = false;
    ui.catOpen = false;
    ui.edit = null;
}

function doSave() {
    const text = ui.text.trim();
    ui.hint = '';
    if (!text) { ui.hint = 'اكتب جملة الأول.'; renderScreen(); return; }

    if (assetIntent(text)) {
        const a = parseAsset(text);
        const value = ui.amount != null ? ui.amount : piastres(a.value);
        const asset = {
            id: uid('as'),
            kind: a.kind || 'other',
            name: (a.short || text).slice(0, 40),
            value,
            monthly: piastres(a.monthly),
            rate: a.rate || 0,
            grams: a.grams || 0,
            note: text,
            created: todayISO(),
        };
        state.assets.push(asset);
        save();
        haptic(14);
        ui.q = value > 0 ? null : { type: 'assetValue', id: asset.id };
        resetComposerKeepQ();
        toast('اتضاف في أصولك');
        renderAll();
        return;
    }

    const p = parseEntry(text, todayISO());
    const kind = ui.kind || p.kind;
    const cat = ui.cat || p.cat;
    const amount = ui.amount != null ? ui.amount : piastres(p.amount);
    if (amount <= 0) {
        ui.q = { type: 'amount', text, kind, cat };
        renderScreen();
        return;
    }
    const saved = commitTx({ id: ui.edit?.id, k: kind, a: amount, c: cat, n: text, d: ui.edit?.d || p.date });
    haptic(14);
    const intent = ui.edit ? null : planKindOf(text);
    if (intent) ui.q = { type: 'plan', text, amount, cat, kind };
    else if (kind === 'in' && !ui.edit) ui.q = { type: 'tenth', id: saved.id, amount };
    else ui.q = null;
    const editing = !!ui.edit;
    resetComposerKeepQ();
    toast(editing ? 'اتحفظ التعديل' : `اتسجل في ${kind === 'in' ? 'دفتر الإيرادات' : 'دفتر المصروفات'} · ${catOf(cat).label}`);
    renderAll();
}

function resetComposerKeepQ() {
    ui.text = '';
    ui.kind = null;
    ui.cat = null;
    ui.amount = null;
    ui.hint = '';
    ui.amountOpen = false;
    ui.catOpen = false;
    ui.edit = null;
}

function savePlanFromQuestion() {
    const q = ui.q;
    const remaining = piastres(num($('#q-remaining')?.value || ''));
    const months = Math.max(1, Math.round(num($('#q-months')?.value || '1')));
    const monthly = remaining > 0 ? Math.round(remaining / months) : q.amount;
    state.plans.push({
        id: uid('plan'),
        n: q.text.slice(0, 40),
        kind: planKindOf(q.text) || 'installment',
        monthly,
        remaining,
        monthsLeft: remaining > 0 ? months : 0,
        cat: q.cat,
        next: todayISO().slice(0, 7),
        created: todayISO(),
    });
    save();
    ui.q = null;
    toast(`بتابع ${q.text.slice(0, 30)} بـ ${fmt(monthly)} في الشهر`);
    renderAll();
}

function payPlan(id) {
    const plan = state.plans.find(p => p.id === id);
    if (!plan) return;
    const month = todayISO().slice(0, 7);
    const amount = plan.kind === 'installment' ? Math.min(plan.monthly, plan.remaining) : plan.monthly;
    commitTx({ k: 'out', a: amount, c: plan.cat, n: `${plan.n} — ${monthLabel(month)}`, d: todayISO(), plan: plan.id });
    plan.remaining = plan.kind === 'installment' ? Math.max(0, plan.remaining - amount) : 0;
    plan.monthsLeft = plan.kind === 'installment' ? Math.max(0, plan.monthsLeft - 1) : 0;
    plan.next = shiftMonth(month, 1);
    plan.done = plan.kind === 'installment' ? plan.remaining <= 0 || plan.monthsLeft <= 0 : false;
    save();
    haptic(14);
    toast(`اتسجل ${fmt(amount)} على ${plan.n}`);
    renderAll();
}

function deleteTx(id) {
    const i = state.txs.findIndex(t => t.id === id);
    if (i < 0) return;
    const [tx] = state.txs.splice(i, 1);
    save();
    haptic(12);
    toast('اتحذفت الحركة', () => {
        state.txs.push(tx);
        save();
        ui.toast = null;
        renderToast();
        renderAll();
    });
    renderAll();
}

/* --------------------------------- events --------------------------------- */
document.addEventListener('click', ev => {
    const target = ev.target.closest('[data-action]');
    if (!target) return;
    const action = target.dataset.action;

    if (action === 'tab') { ui.tab = target.dataset.tab; ui.q = ui.tab === 'home' ? ui.q : null; haptic(8); renderAll(); return; }
    if (action === 'kind') { ui.kind = target.dataset.kind; ui.cat = null; haptic(8); renderScreen(); return; }
    if (action === 'save') { doSave(); return; }
    if (action === 'amount-chip') { ui.amountOpen = !ui.amountOpen; renderParse(); return; }
    if (action === 'amount-done') {
        ui.amount = piastres(num($('#amount-input').value));
        ui.amountOpen = false;
        renderParse();
        return;
    }
    if (action === 'cat-chip') { ui.catOpen = !ui.catOpen; renderParse(); return; }
    if (action === 'pick-cat') { ui.cat = target.dataset.cat; ui.catOpen = false; renderParse(); return; }
    if (action === 'filter-kind') { ui.filter.kind = target.dataset.kind; ui.filter.cat = 'all'; renderAll(); return; }
    if (action === 'filter-month') { ui.filter.month = target.dataset.month; renderAll(); return; }
    if (action === 'filter-cat') { ui.filter.cat = target.dataset.cat; renderAll(); return; }
    if (action === 'edit') {
        const tx = state.txs.find(t => t.id === target.dataset.id);
        if (!tx) return;
        ui.edit = tx;
        ui.text = tx.n || '';
        ui.kind = tx.k;
        ui.cat = tx.c;
        ui.amount = tx.a;
        ui.tab = 'home';
        haptic(8);
        renderAll();
        $('#say')?.focus();
        return;
    }
    if (action === 'del') { deleteTx(target.dataset.id); return; }
    if (action === 'del-editing') {
        const id = ui.edit?.id;
        resetComposer();
        if (id) deleteTx(id);
        renderAll();
        return;
    }
    if (action === 'undo') { ui.toast?.undoFn?.(); return; }
    if (action === 'mic') { startMic(); return; }
    if (action === 'q-close') { ui.q = null; renderScreen(); return; }
    if (action === 'q-amount-save') {
        const amount = piastres(num($('#q-amount')?.value || ''));
        const q = ui.q;
        if (amount <= 0) return;
        commitTx({ k: q.kind, a: amount, c: q.cat, n: q.text, d: parseEntry(q.text, todayISO()).date });
        const intent = planKindOf(q.text);
        ui.q = intent ? { type: 'plan', text: q.text, amount, cat: q.cat, kind: q.kind } : null;
        resetComposerKeepQ();
        haptic(14);
        toast('اتسجلت');
        renderAll();
        return;
    }
    if (action === 'q-asset-value') {
        const value = piastres(num($('#q-value')?.value || ''));
        const asset = state.assets.find(a => a.id === ui.q?.id);
        if (asset && value > 0) { asset.value = value; save(); }
        ui.q = null;
        toast('تمام، حسبت العائد');
        renderAll();
        return;
    }
    if (action === 'tenth') {
        const tx = state.txs.find(t => t.id === ui.q?.id);
        if (tx) { tx.t10 = target.dataset.yes === '1'; save(); }
        ui.q = null;
        toast(target.dataset.yes === '1' ? 'تمام، العُشر محجوز' : 'خلّيها في دماغك، العُشر لسه محجوزش');
        renderAll();
        return;
    }
    if (action === 'q-plan-save') { savePlanFromQuestion(); return; }
    if (action === 'plan-pay') { payPlan(target.dataset.id); return; }
    if (action === 'plan-del') { state.plans = state.plans.filter(p => p.id !== target.dataset.id); save(); renderAll(); return; }
    if (action === 'add-asset') {
        const text = ui.assetText.trim();
        if (!text) return;
        if (!assetIntent(text)) {
            ui.assetText = '';
            ui.hint = 'الجملة دي مش واضح إنها أصل. جرب: «شقة بإيجار ٣٠٠٠»، «وديعة ٥٠ ألف بفايدة ٢٠٪».';
            ui.tab = 'assets';
            renderAll();
            return;
        }
        ui.text = text;
        ui.assetText = '';
        doSave();
        ui.tab = 'assets';
        renderAll();
        return;
    }
    if (action === 'asset-del') { state.assets = state.assets.filter(a => a.id !== target.dataset.id); save(); renderAll(); return; }
    if (action === 'asset-value') {
        const asset = state.assets.find(a => a.id === target.dataset.id);
        if (!asset) return;
        const v = promptValue('قيمة الأصل كام؟', asset.value ? asset.value / 100 : '');
        if (v != null && v > 0) { asset.value = piastres(v); save(); renderAll(); }
        return;
    }
    if (action === 'budget') {
        const id = target.dataset.cat;
        const current = state.prefs.budgets[id] || 0;
        const v = promptValue(`حد ميزانية ${catOf(id).label} في الشهر`, current ? current / 100 : '');
        if (v != null) { state.prefs.budgets[id] = piastres(v); save(); renderAll(); }
        return;
    }
    if (action === 'goal-save') {
        state.prefs.goal = {
            amount: piastres(num($('#goal-amount')?.value || '')),
            date: $('#goal-date')?.value || '',
        };
        save();
        toast('اتحفظ الهدف');
        renderAll();
        return;
    }
    if (action === 'theme') { state.prefs.theme = target.dataset.theme; save(); renderAll(); return; }
    if (action === 'currency') { state.prefs.currency = ($('#currency')?.value || 'ج.م').trim() || 'ج.م'; save(); renderAll(); return; }
    if (action === 'remind') { state.prefs.remindAt = $('#remind')?.value || '21:00'; save(); toast('اتحفظ وقت التذكير'); renderAll(); return; }
    if (action === 'copy-backup') {
        const text = JSON.stringify(exportShape(), null, 2);
        navigator.clipboard?.writeText(text).then(() => toast('اتنسخت')).catch(() => toast('النسخ مش متاح، حدد النص وانسخه بإيدك'));
        return;
    }
    if (action === 'import') {
        const raw = $('#import-text')?.value || '';
        const msg = $('#import-msg');
        try {
            const parsed = JSON.parse(raw);
            if (!parsed || !Array.isArray(parsed.txs)) { if (msg) msg.textContent = 'مفيش قايمة حركات في النسخة.'; return; }
            state.txs = parsed.txs.filter(t => t && typeof t.a === 'number' && typeof t.d === 'string');
            state.assets = Array.isArray(parsed.assets) ? parsed.assets : [];
            state.plans = Array.isArray(parsed.plans) ? parsed.plans : [];
            state.prefs = { ...DEFAULT_STATE.prefs, ...(parsed.prefs || {}) };
            save();
            if (msg) msg.textContent = `تم. استوردت ${state.txs.length} حركة و${state.assets.length} أصل.`;
            renderAll();
        } catch (e) {
            if (msg) msg.textContent = 'النص ده مش نسخة صالحة. اتأكد إنك لصقت النسخة كلها.';
        }
        return;
    }
    if (action === 'reset') {
        if (target.dataset.confirm !== '1') {
            target.dataset.confirm = '1';
            target.textContent = 'متأكد؟ اضغط تاني';
            return;
        }
        state = structuredClone(DEFAULT_STATE);
        save();
        toast('اتمسحت البيانات');
        renderAll();
        return;
    }
});

function grow(el) {
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(160, Math.max(54, el.scrollHeight))}px`;
}

document.addEventListener('input', ev => {
    if (ev.target.id === 'say') { ui.text = ev.target.value; grow(ev.target); renderParse(); return; }
    if (ev.target.id === 'asset-say') { ui.assetText = ev.target.value; return; }
});

document.addEventListener('keydown', ev => {
    if (ev.target.id === 'say' && ev.key === 'Enter' && !ev.shiftKey) { ev.preventDefault(); doSave(); }
    if (ev.target.id === 'q-amount' && ev.key === 'Enter') { document.querySelector('[data-action="q-amount-save"]')?.click(); }
});

function promptValue(label, initial) {
    const raw = window.prompt(label, initial);
    if (raw == null) return null;
    const v = num(raw);
    return Number.isFinite(v) ? v : null;
}

/* ----------------------------------- mic ---------------------------------- */
let recognition = null;
function startMic() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
        ui.hint = 'المتصفح ده مش بيدعم التعرف على الكلام. اكتب، أو استخدم مايك الكيبورد.';
        renderScreen();
        return;
    }
    if (ui.listening && recognition) { recognition.stop(); return; }
    try {
        recognition = new SR();
        recognition.lang = 'ar-EG';
        recognition.interimResults = true;
        recognition.continuous = false;
        recognition.maxAlternatives = 1;
        recognition.onstart = () => { ui.listening = true; ui.hint = 'بتسمع… اتكلم عادي.'; renderScreen(); };
        recognition.onresult = ev => {
            let text = '';
            for (let i = 0; i < ev.results.length; i++) text += ev.results[i][0].transcript;
            ui.text = text.trim();
            const say = $('#say');
            if (say) say.value = ui.text;
            renderParse();
        };
        recognition.onerror = ev => {
            ui.listening = false;
            const map = {
                'not-allowed': 'المتصفح رفض المايك. افتح إذن المايك من إعدادات الموقع، أو استخدم مايك الكيبورد.',
                'no-speech': 'مسمعتش حاجة. جرب تاني.',
                'audio-capture': 'مفيش مايك متاح للجهاز.',
                'network': 'التعرف على الكلام محتاج إنترنت.',
            };
            ui.hint = map[ev.error] || `المايك مش شغال (${ev.error}).`;
            renderScreen();
        };
        recognition.onend = () => { ui.listening = false; ui.hint = ui.hint === 'بتسمع… اتكلم عادي.' ? '' : ui.hint; renderScreen(); };
        recognition.start();
    } catch (e) {
        ui.listening = false;
        ui.hint = 'مقدرتش أشغل المايك. جرب تاني أو استخدم الكيبورد.';
        renderScreen();
    }
}

/* ---------------------------------- boot ---------------------------------- */
save();
renderAll();
