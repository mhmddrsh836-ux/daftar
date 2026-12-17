// Free-text entry parser: reads a sentence the way Mohamed writes or dictates it
// and pulls out the amount, the ledger (expense / income) and a category.
// Pure functions only, so it can be tested outside React.

const AR = '٠١٢٣٤٥٦٧٨٩';
const FA = '۰۱۲۳۴۵۶۷۸۹';

export function normalize(input) {
    if (typeof input !== 'string') return '';
    let s = input;
    s = s.replace(/[٠-٩]/g, d => String(AR.indexOf(d))).replace(/[۰-۹]/g, d => String(FA.indexOf(d)));
    s = s.replace(/٫/g, '.').replace(/[إأآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي');
    s = s.replace(/ـ/g, '').replace(/ة/g, 'ه');
    s = s.replace(/٪/g, '%');
    s = s.replace(/[،؛:!؟?"'()\[\]]/g, ' ').replace(/\s+/g, ' ').trim();
    return s;
}

/* ------------------------------- vocabulary -------------------------------- */

const CURRENCY = ['جنيه', 'جنية', 'ج.م', 'جم', 'ريال', 'دولار', 'يورو', 'قرش', 'قروش', 'بـ', 'ب'];
const PIastre = ['قرش', 'قروش'];
const FOREIGN = ['دولار', 'ريال', 'يورو', 'درهم', 'دينار'];
// words that follow a number and make it a count, not money
const COUNT_NOUNS = ['كتاب', 'كتب', 'مره', 'مرات', 'حبه', 'حبات', 'كيس', 'اكياس', 'علبه', 'علب',
    'كيلو', 'جرام', 'لتر', 'متر', 'شنطه', 'فرده', 'قطعه', 'عدد', 'دسته', 'زجاجه', 'باكيت', 'شهور', 'شهر', 'يوم', 'ايام'];

const EXPENSE_VERBS = [
    'صرفت', 'صرفنا', 'دفعت', 'دفعنا', 'اشتريت', 'شريت', 'جبت', 'حجزت', 'خدت', 'اخدت',
    'ركبت', 'اكلت', 'فطرت', 'اتغديت', 'تغديت', 'تعشيت', 'شربت', 'شحنت', 'حولت',
    'سلفت', 'رديت', 'سددت', 'خرجت', 'لعبت', 'دخلت', 'فاتت', 'كلفني', 'كلفتني', 'باظ',
    'رحت', 'عزمت', 'عزمنا', 'اتكلفت', 'كلفت', 'طلعت', 'وديت', 'صلحت', 'غسلت',
];

const EXPENSE_NOUNS = [
    'قسط', 'اقساط', 'سلفه', 'دوا', 'دواء', 'فاتوره', 'اشتراك', 'ايجار', 'تذكره',
    'بنزين', 'درس', 'كورس', 'صيانه', 'علاج', 'كشف', 'مصاريف', 'مصروف',
    'غدا', 'فطار', 'عشا', 'قهوه', 'كافيه', 'ساندوتش', 'اكل', 'عصير', 'فاكهه',
    'سوبر ماركت', 'بقاله', 'مواصلات', 'تاكسي', 'اوبر', 'مترو', 'هديه',
];

const INCOME_VERBS = [
    'قبضت', 'استلمت', 'اخدت', 'وصلني', 'جاتلي', 'جالي', 'كسبت', 'بعت', 'اتعوضت',
    'حصلت', 'دخللي', 'زودوا', 'اداني', 'ادتني', 'عوضوني', 'ربحت', 'حولي', 'اودعو',
];

const INCOME_NOUNS = ['دخل', 'ايراد', 'راتب', 'مرتب', 'مكافاه', 'مكافأة', 'عيديه', 'عيدية',
    'مكسب', 'ربح', 'كسبان', 'فلوس رجعت', 'رجعتلي', 'عايد', 'عائد', 'فايده', 'فائدة', 'عموله'];

const POCKET_HINTS = ['ماما', 'بابا', 'الوالد', 'الوالده', 'الوالدة', 'اهلي', 'مصروف الجيب', 'مصروف', 'عيديه', 'عيدية'];

const CAT_WORDS = {
    food: ['اكل', 'طعام', 'مطعم', 'مطاعم', 'فطار', 'فطور', 'غدا', 'غداء', 'عشا', 'عشاء', 'كافيه', 'كافي', 'قهوه', 'كوفي',
        'ساندوتش', 'سندوتش', 'برجر', 'بيتزا', 'عصير', 'حلويات', 'شاي', 'فاكهه', 'سوبر ماركت', 'بقاله', 'شيبسي', 'مياه', 'مياه غازيه'],
    transport: ['مواصلات', 'تاكسي', 'اوبر', 'أوبر', 'كريم', 'مترو', 'اتوبيس', 'أتوبيس', 'بنزين', 'سولار', 'توك توك', 'ميكروباص',
        'باص', 'قطار', 'تذكره', 'مشوار', 'سواق', 'اجره المواصلات', 'اندرايف', 'سرفيس'],
    study: ['دروس', 'درس', 'كتب', 'كتاب', 'كورس', 'مذاكره', 'ملزمه', 'بنك اسئله', 'امتحان', 'جامعه', 'كليه', 'مدرسه',
        'مصاريف دراسيه', 'كتب خارجيه', 'سنتر', 'شرح', 'مذكرات'],
    clothes: ['ملابس', 'هدوم', 'تيشيرت', 'بنطلون', 'جزم', 'جزمه', 'حزام', 'كوتشي', 'شراب', 'قميص', 'جاكت'],
    health: ['صحه', 'دوا', 'دواء', 'دكتور', 'دكاتره', 'تحليل', 'اشعه', 'صيدليه', 'علاج', 'كشف', 'اسنان', 'سنان', 'مستشفي', 'روشته'],
    fun: ['ترفيه', 'خرج', 'خروجه', 'عزمت', 'عزيمه', 'سينما', 'لعبه', 'بلايستيشن', 'فيلم', 'حفله', 'ملاهي', 'قهوه مع اصحابي', 'نزهه', 'رحله'],
    home: ['بيت', 'فاتوره', 'فواتير', 'كهربا', 'غاز', 'ايجار', 'انترنت', 'نت', 'ادوات', 'سباك', 'نجار', 'صيانه', 'باقه النت'],
    give: ['هديه', 'هدايا', 'صدقه', 'زكاه', 'تبرع', 'عيديه لحد'],
    debt: ['دين', 'سلفه', 'قرض', 'سداد', 'رديت', 'قرض حسن', 'فلوس لحد', 'قسط'],
    other: ['شحن', 'كارت', 'رصيد', 'خط', 'باقه', 'هديه'],
};

const WORK_WORDS = ['شغل', 'الشغل', 'راتب', 'مرتب', 'مكافاه', 'مكافأة', 'اجره', 'اوفر تايم', 'مشروع', 'فريلانس', 'شغل حر',
    'بعت', 'بيع', 'مكسب', 'عموله', 'تدريس', 'دروس خصوصيه', 'شرح'];

/* ----------------------------- number parsing ------------------------------ */

const UNITS = { 'واحد': 1, 'واحده': 1, 'اتنين': 2, 'اثنين': 2, 'تلاته': 3, 'ثلاثه': 3, 'اربع': 4, 'اربعه': 4, 'خمسه': 5, 'سته': 6, 'سبعه': 7, 'تمانيه': 8, 'ثمانيه': 8, 'تسعه': 9, 'عشره': 10 };
const TEENS = { 'حداشر': 11, 'حدعشر': 11, 'اتناشر': 12, 'اتنعشر': 12, 'تلاتاشر': 13, 'تلتاشر': 13, 'اربعetاشر': 14, 'اربعتاشر': 14, 'خمستاشر': 15, 'ستاشر': 16, 'سبعتاشر': 17, 'تمنتاشر': 18, 'تسعتاشر': 19 };
const TENS = { 'عشرين': 20, 'تلاتين': 30, 'ثلاثين': 30, 'اربعين': 40, 'خمسين': 50, 'ستين': 60, 'سبعين': 70, 'تمانين': 80, 'ثمانين': 80, 'تسعين': 90 };
const HUNDREDS = { 'ميه': 100, 'مايه': 100, 'مئه': 100, 'ميتين': 200, 'تلتميه': 300, 'ربعميه': 400, 'خمسميه': 500, 'ستميه': 600, 'سبعميه': 700, 'تمانميه': 800, 'تسعميه': 900 };
const THOUSANDS = { 'الف': 1000, 'الفين': 2000, 'الاف': 1000, 'الفي': 1000 };

const numWord = t => UNITS[t] ?? TEENS[t] ?? TENS[t] ?? HUNDREDS[t] ?? THOUSANDS[t] ?? null;

function amountFromWords(tokens) {
    // Longest contiguous run of number words; "و" glued prefixes count as continuation.
    const runs = [];
    let run = [];
    for (let i = 0; i < tokens.length; i++) {
        const raw = tokens[i];
        const bare = raw.replace(/^و/, '');
        const v = numWord(bare);
        if (v != null) {
            run.push({ v, i });
        } else if (run.length) {
            runs.push(run);
            run = [];
        }
    }
    if (run.length) runs.push(run);

    const scored = runs.map(r => {
        let total = 0;
        let small = 0;
        for (const item of r) {
            if (item.v >= 1000) {
                if (small > 0 && small < 1000) { total += small * item.v; small = 0; }
                else total += item.v;
            } else {
                small += item.v;
            }
        }
        total += small;
        const after = tokens[(r[r.length - 1].i) + 1] ?? '';
        const before = tokens[(r[0].i) - 1] ?? '';
        const currencyAfter = CURRENCY.some(c => after === c || after.startsWith(c));
        const verbBefore = [...EXPENSE_VERBS, ...INCOME_VERBS].some(v => before === v || before.endsWith(v));
        return { total, score: (currencyAfter ? 4 : 0) + (verbBefore ? 3 : 0) + r.length, index: r[0].i };
    }).filter(s => s.total > 0);

    if (!scored.length) return null;
    scored.sort((a, b) => b.score - a.score || b.total - a.total);
    return scored[0].total;
}

function amountFromDigits(text) {
    // 1,200 / 1200 / 12.5 / 50
    const re = /(\d{1,3}(?:[.,]\d{3})+|\d+(?:[.,]\d{1,2})?)/g;
    const hits = [];
    let m;
    while ((m = re.exec(text))) {
        const raw = m[1].replace(/,/g, '.');
        const v = Number(raw.includes('.') && raw.split('.')[1].length === 3 ? raw.replace(/\./g, '') : raw);
        if (!Number.isFinite(v) || v <= 0) continue;
        const rest = text.slice(m.index + m[0].length).trim().split(' ');
        const next = rest[0] ?? '';
        const nextNext = rest[1] ?? '';
        // a number followed by a counted thing is a quantity, not money
        if (COUNT_NOUNS.includes(next)) continue;
        const mult = /^(الف|الاف|ك|k)$/.test(next) ? 1000 : 1;
        const before = text.slice(0, m.index).trim().split(' ').pop() ?? '';
        const currencyAfter = CURRENCY.some(c => next === c || next.startsWith(c)) || mult > 1;
        const verbBefore = [...EXPENSE_VERBS, ...INCOME_VERBS].some(v => before.endsWith(v));
        const inPiastres = PIastre.includes(next);
        const foreign = FOREIGN.includes(next);
        hits.push({
            value: inPiastres ? v / 100 : v * mult,
            currency: foreign ? 'foreign' : inPiastres ? 'piastre' : 'egp',
            score: (currencyAfter ? 4 : 0) + (verbBefore ? 3 : 0) + (m[1].includes(',') || m[1].includes('.') ? 1 : 0),
        });
    }
    if (!hits.length) return null;
    hits.sort((a, b) => b.score - a.score || b.value - a.value);
    return hits[0];
}

/* -------------------------------- the parse -------------------------------- */

export function parseEntry(text, today) {
    const raw = typeof text === 'string' ? text.trim() : '';
    const s = normalize(raw);
    const tokens = s ? s.split(' ') : [];
    const out = {
        raw,
        text: s,
        amount: 0,
        kind: 'out',
        cat: 'other',
        date: today,
        kindFrom: 'default',
        catFrom: 'default',
        amountFrom: 'none',
        dateFrom: 'today',
        isIncomeNoun: false,
    };
    if (!s) return out;

    const has = words => words.some(w => s.includes(w));

    // ledger
    const incomeHit = INCOME_VERBS.find(v => tokens.includes(v) || s.startsWith(v + ' ') || s.includes(' ' + v + ' '));
    const expenseHit = EXPENSE_VERBS.find(v => tokens.includes(v) || s.startsWith(v + ' ') || s.includes(' ' + v + ' '));
    const fromFamily = /(خدت|اخدت|واخد).*(من )?(بابا|ماما|الوالد|الوالده|اهلي|اخويا|اخويا الكبير)/.test(s);
    const fromPocket = /(خدت|اخدت|حولت|نقلت).*(من )?(الشنطه|الشنطة|المحفظه|المحفظة|البيت|الجيب|الدرج|الحصاله)/.test(s);
    const incomeNoun = has(INCOME_NOUNS);
    const expenseNoun = has(EXPENSE_NOUNS);
    if (fromPocket) { out.kind = 'out'; out.kindFrom = 'default'; }
    else if (incomeHit || fromFamily) { out.kind = 'in'; out.kindFrom = 'verb'; }
    else if (expenseHit) { out.kind = 'out'; out.kindFrom = 'verb'; }
    else if (incomeNoun) { out.kind = 'in'; out.kindFrom = 'noun'; }
    else if (expenseNoun) { out.kind = 'out'; out.kindFrom = 'noun'; }

    // amount
    const digits = amountFromDigits(s);
    if (digits && digits.currency === 'foreign') {
        out.amount = 0;
        out.amountFrom = 'foreign';
        out.needsAmount = true;
    } else if (digits != null) {
        out.amount = digits.value;
        out.amountFrom = digits.currency === 'piastre' ? 'piastre' : 'number';
    }
    else {
        const words = amountFromWords(tokens);
        const moneyContext = has(['جنيه', 'جنية', 'ج.م', 'قرش', 'قروش', 'ريال', 'دولار']) || !!incomeHit || !!expenseHit || incomeNoun;
        if (words != null && moneyContext) { out.amount = words; out.amountFrom = 'words'; }
    }

    // category
    if (out.kind === 'in') {
        if (has(POCKET_HINTS) && !has(WORK_WORDS)) { out.cat = 'pocket'; out.catFrom = 'keyword'; }
        else if (has(['هديه', 'هدية', 'عيديه', 'عيدية'])) { out.cat = 'gift-in'; out.catFrom = 'keyword'; }
        else if (has(['عايد', 'عائد', 'فايده', 'فائدة', 'فوايد', 'ارباح', 'أرباح', 'توزيعات'])) { out.cat = 'return'; out.catFrom = 'keyword'; }
        else if (has(WORK_WORDS) || /^(قبضت|استلمت|كسبت|بعت|ربحت|حصلت)/.test(s)) { out.cat = 'work'; out.catFrom = 'keyword'; }
        else out.cat = 'other-in';
    } else {
        const order = ['debt', 'home', 'health', 'study', 'transport', 'food', 'clothes', 'fun', 'give'];
        const found = order.find(id => has(CAT_WORDS[id]));
        if (found) { out.cat = found; out.catFrom = 'keyword'; }
        else if (has(CAT_WORDS.other)) { out.cat = 'other'; out.catFrom = 'keyword'; }
        else out.cat = 'other';
    }

    // date
    if (has(['اول امبارح', 'اول امس'])) { out.date = shift(today, -2); out.dateFrom = 'word'; }
    else if (has(['امبارح', 'امس'])) { out.date = shift(today, -1); out.dateFrom = 'word'; }
    else if (has(['النهارده', 'اليوم'])) { out.date = today; out.dateFrom = 'word'; }

    out.isIncomeNoun = incomeNoun && out.kind === 'in';
    return out;
}

function shift(iso, days) {
    const d = new Date(`${iso}T12:00:00`);
    d.setDate(d.getDate() + days);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/* ------------------------------ assets & yield ----------------------------- */

const ASSET_KINDS = {
    property: ['شقه', 'شقة', 'عقار', 'ارض', 'أرض', 'محل', 'فيلا', 'عماره', 'عمارة', 'شاليه', 'مخزن'],
    gold: ['دهب', 'ذهب', 'جرام', 'سبيكه', 'سبيكة', 'جنيه دهب', 'ليره دهب'],
    deposit: ['وديعه', 'وديعة', 'شهاده', 'شهادة', 'توفير', 'ادخار', 'حساب بنكي'],
    stocks: ['اسهم', 'أسهم', 'سهم', 'بورصه', 'بورصة', 'صندوق', 'استثمار'],
    vehicle: ['عربيه', 'عربية', 'موتوسيكل', 'توك توك', 'توكتوك'],
    cash: ['كاش', 'في البيت', 'محفظه', 'محفظة', 'خزنه', 'خزنة'],
};

const RENT_WORDS = ['ايجار', 'إيجار', 'بإيجار', 'بايجار', 'اجار'];
const RATE_WORDS = ['فايده', 'فائدة', 'بفايده', 'بفائدة', 'عائد', 'عايد', 'بفايده', 'نسبه'];

function numbersIn(text) {
    const re = /(\d{1,3}(?:[.,]\d{3})+|\d+(?:[.,]\d{1,2})?)/g;
    const out = [];
    let m;
    while ((m = re.exec(text))) {
        const raw = m[1].replace(/,/g, '.');
        const v = Number(raw.includes('.') && raw.split('.')[1].length === 3 ? raw.replace(/\./g, '') : raw);
        if (Number.isFinite(v) && v > 0) {
            const after = text.slice(m.index + m[0].length).trim().split(' ')[0] ?? '';
            const mult = /^(الف|الاف|ألف|آلاف)$/.test(after) ? 1000 : 1;
            out.push({ v: v * mult, i: m.index, len: m[0].length });
        }
    }
    return out;
}

export function parseAsset(input) {
    const raw = typeof input === 'string' ? input.trim() : '';
    const s = normalize(raw);
    const res = { raw, text: s, kind: null, name: raw, short: '', value: 0, monthly: 0, rate: 0, grams: 0, has: false };
    if (!s) return res;

    for (const [kind, words] of Object.entries(ASSET_KINDS)) {
        const hit = words.find(w => s.includes(normalize(w)));
        if (hit) { res.kind = kind; res.has = true; res.short = hit.replace(/ه$/, 'ة'); break; }
    }
    if (!res.has) return res;

    const nums = numbersIn(s);
    const rentIdx = RENT_WORDS.map(w => s.indexOf(normalize(w))).filter(i => i >= 0).sort((a, b) => a - b)[0];
    const rateIdx = RATE_WORDS.map(w => s.indexOf(normalize(w))).filter(i => i >= 0).sort((a, b) => a - b)[0];
    const pct = s.indexOf('%');

    if (rateIdx != null && pct >= 0) {
        const near = nums.find(n => Math.abs(n.i - pct) < 12);
        if (near) res.rate = near.v;
    }
    if (rentIdx != null) {
        const near = nums.find(n => n.i > rentIdx - 2 && n.i - rentIdx < 24);
        if (near) res.monthly = near.v;
    }

    // the biggest remaining number is the asset's value
    const used = [res.monthly, res.rate].filter(Boolean);
    const rest = nums.filter(n => !used.includes(n.v));
    if (rest.length) {
        rest.sort((a, b) => b.v - a.v);
        res.value = rest[0].v;
    }
    if (res.kind === 'gold' && s.includes('جرام')) {
        res.grams = res.value;
        res.value = 0;
    }
    if (res.monthly > 0 && res.value === 0) {
        // "شقة بإيجار ٣٠٠٠" — no value given; leave it for a follow-up question
        res.value = 0;
    }
    return res;
}

export function assetIntent(input) {
    const s = normalize(input);
    if (!s) return false;
    const buyVerb = /(صرفت|دفعت|اشتريت|شريت|جبت|حجزت|خدت|بعت)/.test(s);
    if (buyVerb) return false;
    const incomeVerb = /(جالي|جاتلي|قبضت|استلمت|كسبت|ربحت|وصلني)/.test(s);
    if (incomeVerb) return false;
    if (/^(عايد|عائد|فايده|فائدة|ارباح|أرباح)/.test(s)) return false;
    return Object.values(ASSET_KINDS).some(words => words.some(w => s.includes(normalize(w))));
}
