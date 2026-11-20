(() => {
    const hosts = ['greatviewhardscape.com', 'www.greatviewhardscape.com'];
    if (!hosts.includes(location.hostname) || window !== window.top ||
        new URLSearchParams(location.search).getAll('editor-preview').includes('1') ||
        navigator.globalPrivacyControl === true || window.gvTrackLead) return;

    const adsId = 'AW-17629817661';
    const quoteLabel = 'Czm7COLHr7wdEL3WxtZB';
    const phoneLabel = 'gLQICOXHr7wdEL3WxtZB';
    const pixelId = '26199418993083590';

    function loadTag(src) {
        const script = document.createElement('script');
        script.async = true;
        script.src = src;
        document.head.append(script);
    }

    window.dataLayer = window.dataLayer || [];
    window.gtag = window.gtag || function () { window.dataLayer.push(arguments); };
    window.gtag('js', new Date());
    window.gtag('config', adsId);
    loadTag(`https://www.googletagmanager.com/gtag/js?id=${adsId}`);

    if (!window.fbq) {
        const fbq = window.fbq = function () {
            if (fbq.callMethod) fbq.callMethod.apply(fbq, arguments);
            else fbq.queue.push(arguments);
        };
        window._fbq = fbq;
        fbq.push = fbq;
        fbq.loaded = true;
        fbq.version = '2.0';
        fbq.queue = [];
        loadTag('https://connect.facebook.net/en_US/fbevents.js');
    }
    // Disable automatic event configuration for this pixel. Send only the events below.
    window.fbq('set', 'autoConfig', false, pixelId);
    window.fbq('init', pixelId);
    window.fbq('trackSingle', pixelId, 'PageView');

    function conversion(label, metaEvent) {
        // Provider failures must never affect the quote confirmation or phone link.
        try { window.gtag('event', 'conversion', { send_to: `${adsId}/${label}` }); } catch {}
        try { window.fbq('trackSingle', pixelId, metaEvent); } catch {}
    }

    window.gvTrackLead = () => conversion(quoteLabel, 'Lead');
    document.addEventListener('click', event => {
        if (event.target?.closest?.('a[href^="tel:" i]')) conversion(phoneLabel, 'Contact');
    }, true);
})();
