KellyRecorderFilterKemono = new Object();
// kemono.party -> kemono.su -> kemono.cr, coomer.party -> coomer.su -> coomer.st; pawchive.pw is a kemono clone
KellyRecorderFilterKemono.hosts = ['kemono.cr', 'kemono.su', 'kemono.party', 'coomer.st', 'coomer.su', 'coomer.party', 'pawchive.pw'];
KellyRecorderFilterKemono.isKemono = function(handler, kemonoOnly) {
    for (var i = 0; i < KellyRecorderFilterKemono.hosts.length; i++) {
        if (kemonoOnly && KellyRecorderFilterKemono.hosts[i].indexOf('coomer.') === 0) continue;
        if (handler.url.indexOf(KellyRecorderFilterKemono.hosts[i]) != -1) return true;
    }
    return false;
}

KellyRecorderFilterKemono.isPawchive = function(link) {
    return /(^|\.)pawchive\.pw$/.test(link.hostname);
}

// https://t3.pawchive.pw/f/<id>/<name>?e=<expires>&s=<signature>
KellyRecorderFilterKemono.isSignedFile = function(link) {
    return link.pathname.indexOf('/f/') === 0 && KellyRecorderFilterKemono.isPawchive(link);
}

KellyRecorderFilterKemono.manifest = {host : KellyRecorderFilterKemono.hosts, detectionLvl : ['imagePreview', 'imageOriginal', 'imageByDocument']};

KellyRecorderFilterKemono.parseImagesDocByDriver = function(handler, data) {
    
    if (!KellyRecorderFilterKemono.isKemono(handler) && data.thread.response) return;
    
    var parser = new DOMParser();
    var doc = parser.parseFromString(data.thread.response, 'text/html');
    
    var images = doc.querySelectorAll('.fileThumb');
    for (var i = 0; i < images.length; i++) {
        var rawHref = images[i].getAttribute('href');
        if (!rawHref) continue;
        
        var link = KellyTools.getLocationFromUrl(rawHref.indexOf('/') === 0 && rawHref.indexOf('//') !== 0 ? 'https://' + handler.hostname + rawHref : rawHref);
        if (link.pathname.indexOf('/data/') === 0 && KellyRecorderFilterKemono.isPawchive(link)) {
            // pawchive: https://n4.pawchive.pw/data/2e0/48/<hash>.jpg?f=<name> - only that file server has the file, keep the link as is
            handler.imagesPool.push({relatedSrc : [link.href]});
        } else if (link.pathname.indexOf('/data/') === 0) {
            handler.imagesPool.push({relatedSrc : ['https://' + handler.hostname + link.pathname]});
        } else if (KellyRecorderFilterKemono.isSignedFile(link)) {
            // pawchive serves originals as signed, temporary links (keep the query string)
            handler.imagesPool.push({relatedSrc : [link.href]});
        }
    }

    data.thread.response = ''; 
    return true;
}    
 
// kemono-like site that the url belongs to (any subdomain), or false
KellyRecorderFilterKemono.getHost = function(url) {
    var link = typeof url == 'string' ? KellyTools.getLocationFromUrl(url) : url;
    if (!link || !link.hostname) return false;
    for (var i = 0; i < KellyRecorderFilterKemono.hosts.length; i++) {
        var host = KellyRecorderFilterKemono.hosts[i];
        if (link.hostname == host || link.hostname.substr(-(host.length + 1)) == '.' + host) return host;
    }
    return false;
}

// files are linked as .../<hash>.jpg?f=<original name>; save them under the original name
KellyRecorderFilterKemono.getDownloadFileName = function(handler, data) {
    var link = KellyTools.getLocationFromUrl(data.url);
    if (!KellyRecorderFilterKemono.getHost(link) || !link.searchParams) return;
    
    var name = link.searchParams.get('f');
    if (!name) return;
    
    if (name.lastIndexOf('.') > 0) name = name.substr(0, name.lastIndexOf('.')); // the extension is taken from the url
    return name;
}

// these sites block clients that send many requests at once (pawchive asks for at most 1 request per second);
// the speed settings are capped while working with them
KellyRecorderFilterKemono.rateLimit = {
    docThread : {maxThreads : 1, timeoutOnEnd : '1.1,1.3,1.6', pauseEvery : '30,40', pauseTimer : '5,8'},
    imgLoaderMaxThreads : 2,
    download : {maxDownloadsAtTime : 2, interval : 1.5},
};

KellyRecorderFilterKemono.onInitDocLoader = function(handler, data) {
    if (!KellyRecorderFilterKemono.isKemono(handler)) return;
    
    var limit = KellyRecorderFilterKemono.rateLimit, threadOptions = {};
    for (var k in data.docLoader.threadOptions) threadOptions[k] = data.docLoader.threadOptions[k];
    for (var k in limit.docThread) threadOptions[k] = limit.docThread[k];
    threadOptions.imgLoaderMaxThreads = Math.min(parseInt(threadOptions.imgLoaderMaxThreads) || 1, limit.imgLoaderMaxThreads);
    
    data.docLoader.threadOptions = threadOptions; // a copy, the user's settings stay as they are
    data.docLoader.thread.updateCfg(threadOptions);
}

KellyRecorderFilterKemono.getRateLimit = function(handler, data) {
    if (KellyRecorderFilterKemono.isKemono(handler)) return KellyRecorderFilterKemono.rateLimit.download;
}

KellyRecorderFilterKemono.onStartRecord = function(handler, data) {
     if (!KellyRecorderFilterKemono.isKemono(handler, true)) return;
     handler.allowDuplicates = true;
}

KellyRecorderFilterKemono.hosts.forEach(function(host) {
    var patterns = [['/thumbnail/', 'imagePreview']];
    if (host == 'pawchive.pw') {
        patterns.push([new RegExp('//t[0-9]*\\.pawchive\\.pw/f/'), 'imageOriginal']);
        patterns.push([new RegExp('//n[0-9]*\\.pawchive\\.pw/data/'), 'imageOriginal']);
    }
    KellyPageWatchdog.validators.push({url : host, host : host, patterns : patterns});
});

KellyPageWatchdog.filters.push(KellyRecorderFilterKemono);
