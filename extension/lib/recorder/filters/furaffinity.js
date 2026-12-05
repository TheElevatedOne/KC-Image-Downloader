// Fur Affinity: galleries, favorites and search show thumbnails t.furaffinity.net/<id>@<size>-<timestamp>.jpg
// inside <a href="/view/<id>/">. The original (d.furaffinity.net/art/<user>/<timestamp>/<name>) can't be built from
// the thumbnail, it is read from the submission page: #submissionImg[data-fullview-src] or the Download button.

var KellyRecorderFilterFurAffinity = new Object();
KellyRecorderFilterFurAffinity.manifest = {host : 'furaffinity.net', detectionLvl : ['imagePreview', 'imageOriginal', 'imageByDocument']};

KellyRecorderFilterFurAffinity.isFA = function(handler) {
    return handler.url && handler.url.indexOf('furaffinity.net') != -1;
}

KellyRecorderFilterFurAffinity.thumbRegExp = /\/\/t\.furaffinity\.net\/(\d+)@\d+-(\d+)\./;

// thumbnail -> related submission page, preview at 600 px (the size the submission page uses)
KellyRecorderFilterFurAffinity.addItemByDriver = function(handler, data) {

    if (!KellyRecorderFilterFurAffinity.isFA(handler) || data.el.tagName != 'IMG') return;

    // recording on a submission page: the shown image is a preview, the original is in data-fullview-src
    if (data.el.id == 'submissionImg' && data.el.getAttribute('data-fullview-src')) {
        handler.addSingleSrc(data.item, data.el.getAttribute('data-fullview-src'), 'addSrcFromAttributes-src', data.el, 'imageOriginal');
        return data.item.relatedSrc.length ? handler.addDriverAction.ADD : handler.addDriverAction.SKIP;
    }

    var src = data.el.getAttribute('src') || '';
    var match = KellyRecorderFilterFurAffinity.thumbRegExp.exec(src);
    if (!match) return;

    handler.addSingleSrc(data.item, 'https://t.furaffinity.net/' + match[1] + '@600-' + match[2] + '.jpg', 'addSrcFromAttributes-src', data.el, 'imagePreview');
    if (!data.item.relatedSrc.length) return handler.addDriverAction.SKIP;

    data.item.relatedDoc = 'https://www.furaffinity.net/view/' + match[1] + '/';
    return handler.addDriverAction.ADD;
}

KellyRecorderFilterFurAffinity.parseImagesDocByDriver = function(handler, data) {

    if (!KellyRecorderFilterFurAffinity.isFA(handler) || !data.thread.response) return;

    var doc = new DOMParser().parseFromString(data.thread.response, 'text/html');
    var image = doc.getElementById('submissionImg'), src = image ? image.getAttribute('data-fullview-src') : false;

    if (!src) {
        var buttons = doc.querySelectorAll('.download a, a.button[href*="d.furaffinity.net/art/"]');
        if (buttons.length) src = buttons[0].getAttribute('href');
    }

    if (src) {
        handler.imagesPool.push({relatedSrc : [src.indexOf('//') === 0 ? 'https:' + src : src], relatedGroups : [['imageOriginal']]});
    } else if (doc.querySelector('.redirect-message, #standardpage .notice-message')) {
        handler.docLoader.lastError = '<b>' + handler.url + '</b> - Fur Affinity shows no image (mature or adult submission while logged out, or a story / music file)';
    } else {
        handler.docLoader.lastError = 'Original image not found in document : <br> <b>' + handler.url + '</b>';
    }

    data.thread.response = '';
    return true;
}

// submission pages load at the normal related-links speed; only the file downloads are spaced out
KellyRecorderFilterFurAffinity.rateLimit = {
    download : {maxDownloadsAtTime : 2, interval : 1},
};

KellyRecorderFilterFurAffinity.getRateLimit = function(handler, data) {
    if (KellyRecorderFilterFurAffinity.isFA(handler)) return KellyRecorderFilterFurAffinity.rateLimit.download;
}

KellyPageWatchdog.validators.push({url : 'furaffinity.net', host : 'furaffinity.net', patterns : [
    ['t.furaffinity.net/', 'imagePreview'],
    ['d.furaffinity.net/art/', 'imageOriginal'],
]});

KellyPageWatchdog.filters.push(KellyRecorderFilterFurAffinity);
