// Downloads the signed XPI of an add-on version that was already submitted to AMO (for example when
// `web-ext sign` timed out waiting for approval, or a rerun hits "Version x already exists").
// Polls until Mozilla has signed it. Usage: node amo-download.mjs <addon-guid> <version> <out.xpi> [wait-minutes]
// Needs AMO_JWT_ISSUER and AMO_JWT_SECRET.
import crypto from 'node:crypto';
import fs from 'node:fs';

const [guid, version, out, waitMinutes = '60'] = process.argv.slice(2);
const issuer = process.env.AMO_JWT_ISSUER, secret = process.env.AMO_JWT_SECRET;
if (!guid || !version || !out || !issuer || !secret) {
    console.error('usage: AMO_JWT_ISSUER=.. AMO_JWT_SECRET=.. node amo-download.mjs <guid> <version> <out.xpi> [wait-minutes]');
    process.exit(2);
}

const b64 = (data) => Buffer.from(typeof data == 'string' ? data : JSON.stringify(data)).toString('base64url');
function authHeader() {
    const now = Math.floor(Date.now() / 1000);
    const body = b64({alg : 'HS256', typ : 'JWT'}) + '.' + b64({iss : issuer, jti : crypto.randomUUID(), iat : now, exp : now + 60});
    return 'JWT ' + body + '.' + crypto.createHmac('sha256', secret).update(body).digest('base64url');
}

const api = 'https://addons.mozilla.org/api/v5/addons/addon/' + encodeURIComponent(guid) + '/versions/v' + encodeURIComponent(version) + '/';
const deadline = Date.now() + parseFloat(waitMinutes) * 60000;

while (true) {
    const res = await fetch(api, {headers : {Authorization : authHeader()}});
    if (!res.ok) throw new Error('AMO ' + res.status + ': ' + (await res.text()).slice(0, 300));

    const file = (await res.json()).file;
    console.log('AMO file status: ' + (file ? file.status : 'none'));

    if (file && file.status == 'public' && file.url) {
        const xpi = await fetch(file.url, {headers : {Authorization : authHeader()}});
        if (!xpi.ok) throw new Error('download ' + xpi.status);
        fs.writeFileSync(out, Buffer.from(await xpi.arrayBuffer()));
        console.log('saved ' + out);
        break;
    }
    if (file && file.status == 'disabled') throw new Error('Mozilla rejected version ' + version);
    if (Date.now() > deadline) throw new Error('not signed within ' + waitMinutes + ' minutes');

    await new Promise((resolve) => setTimeout(resolve, 30000));
}
