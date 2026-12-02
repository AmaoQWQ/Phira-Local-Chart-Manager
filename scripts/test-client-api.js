// Phira-Pro API-switch contract: only generated accounts, assets and HTTPS upstream.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const https = require("node:https");
const net = require("node:net");
const os = require("node:os");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { randomUUID } = require("node:crypto");
const { PrivateChartStore } = require("../dist/private-chart");

const root = path.resolve(__dirname, "..");
const testRoot = fs.mkdtempSync(path.join(os.tmpdir(), "plcm-client-api-"));
const token = randomUUID();
const calls = [];
let child, upstream;

async function unusedPort() {
  const server = net.createServer();
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const port = server.address().port;
  await new Promise(resolve => server.close(resolve));
  return port;
}

function request(port, route, { local = false, method = "GET", body, headers = {} } = {}) {
  return new Promise((resolve, reject) => {
    const data = body === undefined ? "" : JSON.stringify(body);
    const req = (local ? http : https).request({
      hostname: "127.0.0.1", port, path: route, method, rejectUnauthorized: false,
      headers: { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(data), ...headers },
    }, res => {
      const chunks = [];
      res.on("data", chunk => chunks.push(chunk));
      res.on("end", () => {
        const raw = Buffer.concat(chunks);
        let json;
        try { json = JSON.parse(raw.toString("utf8")); } catch {}
        resolve({ status: res.statusCode, headers: res.headers, raw, json });
      });
    });
    req.on("error", reject);
    req.end(data);
  });
}

async function stopGateway() {
  if (!child || child.exitCode !== null || child.signalCode !== null) return;
  const exited = new Promise(resolve => child.once("exit", resolve));
  child.kill();
  await exited;
}

async function main() {
  const cert = require("selfsigned").generate([{ name: "commonName", value: "localhost" }], {
    keySize: 2048, days: 1, algorithm: "sha256",
    extensions: [{ name: "basicConstraints", cA: true }, { name: "subjectAltName", altNames: [{ type: 7, ip: "127.0.0.1" }] }],
  });
  const certPath = path.join(testRoot, "server.crt"), keyPath = path.join(testRoot, "server.key");
  fs.writeFileSync(certPath, cert.cert);
  fs.writeFileSync(keyPath, cert.private);
  upstream = https.createServer({ cert: cert.cert, key: cert.private }, async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const body = Buffer.concat(chunks).toString("utf8");
    const url = new URL(req.url, "https://localhost");
    calls.push({ path: url.pathname, query: url.search, method: req.method, body, authorization: req.headers.authorization });
    res.setHeader("Content-Type", "application/json");
    if (url.pathname === "/login") {
      const input = JSON.parse(body);
      if (input.refreshToken === "rejected") {
        res.statusCode = 401;
        return res.end(JSON.stringify({ code: "EXPIRED", error: "expired fixture refresh token" }));
      }
      return res.end(JSON.stringify({ id: 42, token: "fixture-access", refreshToken: "fixture-refresh" }));
    }
    if (url.pathname === "/me") {
      res.statusCode = req.headers.authorization === "Bearer fixture-access" ? 200 : 401;
      return res.end(JSON.stringify(res.statusCode === 200 ? { id: 42, name: "Fixture player" } : { code: "UNAUTHENTICATED", error: "fixture unauthorized" }));
    }
    if (url.pathname === "/chart") return res.end(JSON.stringify({ count: 0, results: [] }));
    res.statusCode = 404;
    res.end("{}");
  });
  await new Promise(resolve => upstream.listen(0, "127.0.0.1", resolve));
  const publicPort = await unusedPort(), adminPort = await unusedPort();
  const directUrl = `https://127.0.0.1:${publicPort}`;
  const chartsPath = path.join(testRoot, "charts");
  const files = { packageFile: Buffer.from("synthetic-package"), illustration: Buffer.from("synthetic-cover"), music: Buffer.from("synthetic-music"), preview: Buffer.from("synthetic-preview") };
  new PrivateChartStore(chartsPath).create({ id: -101, name: "API switch fixture", listed: true }, files);
  const env = {
    ...process.env, HOST: "127.0.0.1", PORT: String(publicPort), ADMIN_PORT: String(adminPort),
    ADMIN_TOKEN: token, MULTIPLAYER_ENABLED: "false", PMP_MONITOR_ENABLED: "false",
    PRIVATE_CHARTS_PATH: chartsPath, PRIVATE_CHART_LISTING: "true",
    INSTANCE_REGISTRY_PATH: path.join(testRoot, "instances.json"),
    PRIVATE_RECORDS_PATH: path.join(testRoot, "records.json"), PRIVATE_RECORDS_DB_PATH: path.join(testRoot, "records.sqlite"),
    PRIVATE_RECORD_VERIFICATION_KEY_PATH: path.join(testRoot, "no-verification-key.bin"),
    PRIVATE_RECORD_DECODER_PLUGIN: path.join(testRoot, "no-decoder.js"), PRIVATE_TOKEN_CAPTURE_PATH: "",
    LOG_TO_FILE: "false", DEBUG_BODY: "false", PUBLIC_BASE_URL: "", HOMEPAGE_HOST: "",
    UPSTREAM_BASE_URL: `https://127.0.0.1:${upstream.address().port}`,
    TLS_CERT_PATH: certPath, TLS_KEY_PATH: keyPath, NODE_EXTRA_CA_CERTS: certPath,
  };
  async function startGateway(publicBaseUrl = "") {
    await stopGateway();
    child = spawn(process.execPath, [path.join(root, "dist", "index.js")], {
      // No machine .env is loaded; every writable path is inside testRoot.
      cwd: testRoot, env: { ...env, PUBLIC_BASE_URL: publicBaseUrl }, windowsHide: true, stdio: "ignore",
    });
    for (let i = 0; i < 60; i++) {
      if (child.exitCode !== null) throw new Error("Isolated Gateway exited during startup");
      try { if ((await request(publicPort, "/health")).status === 200) return; } catch {}
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    throw new Error("Isolated Gateway did not start");
  }
  const admin = (route, method = "GET", body) => request(adminPort, "/api/admin/" + route, { local: true, method, body, headers: { Authorization: "Bearer " + token, "X-Admin-Reason": "Synthetic client API regression" } });
  await startGateway();
  assert.equal((await request(publicPort, "/api/admin/client-connection")).status, 401);
  const registered = await request(publicPort, "/api/admin/auth/register", {
    method: "POST", headers: { "X-Admin-Request": "1" }, body: {
      username: "client-member", password: randomUUID(),
      application: { reason: "Test direct client access", useType: "personal", organization: "", socialAccount: "test-fixture", notes: "" },
    },
  });
  assert.equal(registered.status, 201);
  const cookie = registered.headers["set-cookie"][0].split(";")[0];
  const memberOptions = { headers: { Cookie: cookie } };
  assert.equal((await request(publicPort, "/api/admin/client-connection", memberOptions)).status, 403);
  assert.equal((await admin(`users/${registered.json.user.id}/review`, "POST", { revision: 1, decision: "approved" })).status, 200);
  const connection = await request(publicPort, "/api/admin/client-connection?instance=nonexistent", memberOptions);
  assert.equal(connection.status, 200, "An approved member without instances can read connection information");
  assert.deepEqual(connection.json, { apiUrl: directUrl, source: "request", localOnly: true, requiresDnsOverride: false });
  assert.equal((await admin("client-connection")).json.apiUrl, directUrl, "Local admin must advertise HTTPS PORT, not ADMIN_PORT");
  const virtualHost = await request(publicPort, "/api/admin/client-connection", { headers: { Cookie: cookie, Host: "charts.example.test:8443", "X-Forwarded-Host": "untrusted.test" } });
  assert.equal(virtualHost.json.apiUrl, "https://charts.example.test:8443");
  assert.equal(virtualHost.json.localOnly, false);

  const loginBody = { email: "fixture@example.test", password: "fixture-password", cancelDeleteRequest: false, clientVersion: "0.8.3-pro.19", clientFlavor: "none" };
  const login = await request(publicPort, "/login", { method: "POST", body: loginBody });
  assert.equal(login.status, 200);
  assert.equal(login.json.refreshToken, "fixture-refresh");
  const refreshBody = { refreshToken: "fixture-refresh", cancelDeleteRequest: false, clientVersion: "0.8.3-pro.19", clientFlavor: "none" };
  assert.equal((await request(publicPort, "/login", { method: "POST", body: refreshBody })).status, 200);
  assert.deepEqual(calls.filter(call => call.path === "/login").map(call => JSON.parse(call.body)), [loginBody, refreshBody]);
  const expired = await request(publicPort, "/me", { headers: { Authorization: "Bearer expired-access" } });
  assert.equal(expired.status, 401);
  const rejectedRefresh = await request(publicPort, "/login", { method: "POST", body: { ...refreshBody, refreshToken: "rejected" } });
  assert.equal(rejectedRefresh.status, 401);
  assert.equal(rejectedRefresh.json.code, "EXPIRED");
  assert.equal((await request(publicPort, "/me", { headers: { Authorization: "Bearer fixture-access" } })).json.id, 42);
  assert.equal(calls.find(call => call.path === "/me").authorization, "Bearer expired-access");

  const list = await request(publicPort, "/chart?page=1&search=API", { headers: { Authorization: "Bearer fixture-access" } });
  assert.equal(list.status, 200);
  assert.equal(list.json.results[0].id, -101);
  assert.equal(calls.find(call => call.path === "/chart").query, "?page=1&search=API");
  const detail = await request(publicPort, "/chart/-101");
  const localDetail = await request(adminPort, "/chart/-101", { local: true });
  for (const [field, fixture] of [["file", "packageFile"], ["illustration", "illustration"], ["preview", "preview"]]) {
    assert.equal(new URL(detail.json[field]).origin, directUrl);
    assert.equal(detail.json[field], list.json.results[0][field]);
    assert.equal(localDetail.json[field], detail.json[field]);
    const downloaded = await request(publicPort, new URL(detail.json[field]).pathname);
    assert.equal(downloaded.status, 200);
    assert.deepEqual(downloaded.raw, files[fixture]);
  }
  assert.equal(calls.some(call => call.path.includes("-101") || call.path.startsWith("/private-")), false, "Private details and files must stay on PLCM");

  for (const publicBaseUrl of ["https://charts.example.test:8443", "https://phira.5wyxi.com"]) {
    await startGateway(publicBaseUrl);
    const configured = await admin("client-connection");
    assert.equal(configured.json.apiUrl, publicBaseUrl);
    assert.equal(configured.json.source, "configured");
    assert.equal(configured.json.requiresDnsOverride, publicBaseUrl.includes("phira.5wyxi.com"));
    assert.equal((await request(publicPort, "/chart/-101")).json.file, publicBaseUrl + "/private-charts/-101.pez");
    assert.equal((await request(publicPort, "/chart")).json.results[0].file, publicBaseUrl + "/private-charts/-101.pez");
  }
  console.log("PASS client API: direct non-443 HTTPS, scoped member access, login/refresh forwarding, auth errors, list/detail/download origins, local admin port and stock DNS compatibility");
}

main().catch(error => {
  console.error(String(error.stack || error).replaceAll(token, "[redacted]"));
  process.exitCode = 1;
}).finally(async () => {
  await stopGateway();
  if (upstream) { upstream.closeAllConnections(); await new Promise(resolve => upstream.close(resolve)); }
  const resolved = path.resolve(testRoot);
  if (path.dirname(resolved) !== path.resolve(os.tmpdir()) || !path.basename(resolved).startsWith("plcm-client-api-")) throw new Error("Unsafe test cleanup path");
  fs.rmSync(resolved, { recursive: true, force: true });
});
