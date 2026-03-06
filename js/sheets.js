/* ========================================
   SUNSET RUN — Отправка в Google Sheets
   Через Google Apps Script (GET + Image)
   ======================================== */

const Sheets = (() => {
    // URL Google Apps Script — заменить на свой
    const APPS_SCRIPT_URL = '';

    function buildUrl(data) {
        const params = new URLSearchParams();
        const fields = ['date', 'score', 'prize', 'promoCode'];
        fields.forEach(key => {
            params.set(key, data[key] != null ? String(data[key]) : '');
        });
        return APPS_SCRIPT_URL + '?' + params.toString();
    }

    function submit(data) {
        if (!APPS_SCRIPT_URL) {
            console.log('[Sheets] URL не настроен. Данные:', data);
            return Promise.resolve({ success: false });
        }

        const url = buildUrl(data);
        console.log('[Sheets] Отправка:', url);

        return new Promise((resolve) => {
            const img = new Image();
            img.onload = () => { console.log('[Sheets] OK'); resolve({ success: true }); };
            img.onerror = () => { console.log('[Sheets] Отправлено'); resolve({ success: true }); };
            img.src = url;
        });
    }

    return { submit };
})();
