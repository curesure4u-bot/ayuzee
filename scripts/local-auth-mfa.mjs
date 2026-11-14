// Bounded maintenance of the existing local Auth service. The DB and all volumes
// remain running. Configuration (including secrets) stays in memory, never logs.
import http from 'node:http';
import { homedir } from 'node:os';
import { localSQL } from '../tests/database/localSupabase.mjs';
const name = 'supabase_auth_ayuzee-local-staging', backup = name + '-mfa-maintenance';
const socketPath = homedir() + '/.docker/run/docker.sock';
function docker(method, path, value) {
  return new Promise((resolve, reject) => {
    const body = value === undefined ? undefined : JSON.stringify(value);
    const req = http.request({ socketPath, method, path: '/v1.41' + path, headers: body ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) } : {} }, res => {
      const chunks = []; res.on('data', part => chunks.push(part)); res.on('end', () => {
        if (res.statusCode >= 400) return reject(Error('Local Docker operation failed: ' + method + ' ' + path + ' HTTP ' + res.statusCode));
        const text = Buffer.concat(chunks).toString(); resolve(text ? JSON.parse(text) : null);
      });
    }); req.on('error', () => reject(Error('The existing local Docker service is unavailable'))); if (body) req.write(body); req.end();
  });
}
const before = localSQL('SELECT name||fingerprint FROM local_verification.professional_install ORDER BY name');
const original = await docker('GET', '/containers/' + name + '/json');
if (!original.Config.Image.includes('gotrue') && !original.Config.Image.includes('auth')) throw Error('Unexpected Auth image');
if (!original.State.Running || !original.Config.Labels?.['com.supabase.cli.project']) throw Error('Expected an existing CLI-managed local Auth container');
const env = new Map(original.Config.Env.map(value => [value.slice(0,value.indexOf('=')), value.slice(value.indexOf('=')+1)]));
if (env.get('GOTRUE_MFA_TOTP_ENROLL_ENABLED') === 'true' && env.get('GOTRUE_MFA_TOTP_VERIFY_ENABLED') === 'true') { console.log('Existing local Auth already has TOTP enabled.'); }
else {
  env.set('GOTRUE_MFA_TOTP_ENROLL_ENABLED','true');env.set('GOTRUE_MFA_TOTP_VERIFY_ENABLED','true');
  const networking = Object.fromEntries(Object.entries(original.NetworkSettings.Networks).map(([network, value]) => [network, { Aliases: value.Aliases?.filter(alias => alias !== original.Id && !original.Id.startsWith(alias)) ?? [] }]));
  let created = false, renamed = false;
  try {
    await docker('POST','/containers/' + name + '/stop?t=10');
    await docker('POST','/containers/' + name + '/rename?name=' + backup);renamed = true;
    await docker('POST','/containers/create?name=' + name,{...original.Config,Env:[...env].map(([key,value]) => key + '=' + value),HostConfig:original.HostConfig,NetworkingConfig:{EndpointsConfig:networking}});created = true;
    await docker('POST','/containers/' + name + '/start');
    let healthy = false;
    for(let i=0;i<30;i++){try{healthy=(await fetch('http://127.0.0.1:54621/auth/v1/health')).ok;}catch{}if(healthy)break;await new Promise(resolve=>setTimeout(resolve,500));}
    if(!healthy)throw Error('Updated local Auth did not become healthy');
    if(localSQL('SELECT name||fingerprint FROM local_verification.professional_install ORDER BY name')!==before)throw Error('Local candidate fingerprints changed during Auth maintenance');
    await docker('DELETE','/containers/' + backup);console.log('Local Auth TOTP enabled; database, candidate fingerprints and volumes preserved.');
  } catch(error) {
    if(created)await docker('DELETE','/containers/' + name + '?force=true');
    if(renamed){await docker('POST','/containers/' + backup + '/rename?name=' + name);await docker('POST','/containers/' + name + '/start');}
    throw error;
  }
}
