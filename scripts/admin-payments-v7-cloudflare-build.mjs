import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import {
  FINAL_LIVE_ADMIN_SOURCE_COMMIT,
  recoverLiveAdminWorkspace,
} from './admin-payments-v7-final-live-source.mjs';
import { stripOwnerBuildIndicator } from './admin-owner-production-diagnostics-policy.mjs';
import { applyPortalPostgrestReadFallback } from './portal-postgrest-read-fallback.mjs';

const ROOT = process.cwd();
const LIVE_COMMIT = FINAL_LIVE_ADMIN_SOURCE_COMMIT;
const npmBin = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const OPERATIONS_CENTER_OVERRIDES = [
  'functions/portal/admin-approved-shell-v455-ui.js',
  'functions/portal/deals-current-state-ui.js',
  'functions/portal/admin-operations-command-center-v11-owner-ai.js',
  'functions/portal/signature-077-stage.js',
  'portal-src/current/admin.html',
];

function run(command, args, options = {}) {
  return execFileSync(command, args, {
    cwd: ROOT,
    encoding: 'utf8',
    stdio: 'inherit',
    maxBuffer: 64 * 1024 * 1024,
    ...options,
  });
}

function hasCommit(commit) {
  try {
    execFileSync('git', ['cat-file', '-e', `${commit}^{commit}`], {
      cwd: ROOT,
      stdio: 'ignore',
    });
    return true;
  } catch {
    return false;
  }
}

if (!hasCommit(LIVE_COMMIT)) {
  run('git', ['fetch', '--no-tags', '--depth=1', 'origin', LIVE_COMMIT]);
}
if (!hasCommit(LIVE_COMMIT)) {
  throw new Error(`PAYMENTS_V7_LIVE_SOURCE_COMMIT_UNAVAILABLE:${LIVE_COMMIT}`);
}

const tempParent = mkdtempSync(join(tmpdir(), 'rona-payments-v7-cloudflare-'));
const worktree = join(tempParent, 'live');
let worktreeAdded = false;

try {
  run('git', ['worktree', 'add', '--detach', worktree, LIVE_COMMIT]);
  worktreeAdded = true;

  const recovered = recoverLiveAdminWorkspace(worktree);
  console.log(`PAYMENTS_V7_CLOUDFLARE_BASE=${LIVE_COMMIT}`);
  console.log(`PAYMENTS_V7_CLOUDFLARE_PRESENTATION=${recovered.presentation}`);

  const postgrestFallback = applyPortalPostgrestReadFallback(worktree);
  console.log(`PORTAL_POSTGREST_READ_FALLBACK=${postgrestFallback.contract}`);

  for (const path of OPERATIONS_CENTER_OVERRIDES) {
    const source = join(ROOT, path);
    const destination = join(worktree, path);
    if (!existsSync(source)) throw new Error(`OPERATIONS_CENTER_OVERRIDE_MISSING:${path}`);
    mkdirSync(dirname(destination), { recursive: true });
    cpSync(source, destination, { force: true });
  }
  const adminMainPath = join(worktree, 'functions/portal/admin-main-ui-current.js');
  const adminMainSource = readFileSync(adminMainPath, 'utf8');
  const v10Import = "import { patchAdminOperationsCommandCenterV10Clean, OPERATIONS_COMMAND_CENTER_VERSION } from './admin-operations-command-center-v10-clean.js';";
  const v11Import = "import { patchAdminOperationsCommandCenterV11 as patchAdminOperationsCommandCenterV10Clean, OPERATIONS_COMMAND_CENTER_VERSION } from './admin-operations-command-center-v11-owner-ai.js';";
  if (!adminMainSource.includes(v10Import)) {
    throw new Error('OWNER_AI_COMMAND_CENTER_V11_IMPORT_SOURCE_MISMATCH');
  }
  writeFileSync(adminMainPath, adminMainSource.replace(v10Import, v11Import));
  console.log('OPERATIONS_CENTER_V11_OWNER_AI=READY base=v10-clean owner-ai=post-v10-adapter');

  // Production owner portals must never expose the internal build/data badge.
  // Enforce this against the pinned prepaint runtime before bundling. If the
  // upstream runtime changes shape, fail the build instead of shipping a new
  // diagnostic badge by accident.
  const ownerPrepaintPath = join(worktree, 'functions/portal/owner-ui-chunks/chunk15-base.js');
  if (!existsSync(ownerPrepaintPath)) {
    throw new Error('OWNER_BUILD_INDICATOR_POLICY_RUNTIME_MISSING');
  }
  const ownerPrepaintSource = readFileSync(ownerPrepaintPath, 'utf8');
  writeFileSync(ownerPrepaintPath, stripOwnerBuildIndicator(ownerPrepaintSource));
  console.log('OWNER_PRODUCTION_BUILD_INDICATOR=DISABLED');

  // The current release owns the canonical Payments V8 patching and money-display
  // contract. Do not overlay older main-branch runtime helpers over that release:
  // doing so breaks the release middleware's canonical formatter gate.
  console.log('PAYMENTS_V7_RUNTIME_SOURCE=RELEASE_CURRENT');
  console.log('PAYMENTS_FINANCE_RECONCILIATION_DIFFERENCE_SOURCE=RELEASE_CURRENT');

  const routesPath = join(worktree, '_routes.json');
  let routesSource = readFileSync(routesPath, 'utf8');
  const routesConfig = JSON.parse(routesSource);
  if (!Array.isArray(routesConfig.include)) throw new Error('CLOUDFLARE_ROUTES_INCLUDE_MISSING');
  if (!routesConfig.include.includes('/assistant/*')) routesConfig.include.push('/assistant/*');
  if (Array.isArray(routesConfig.exclude) && routesConfig.exclude.some((route) => route === '/assistant/*' || route === '/assistant/authorize*')) {
    throw new Error('ASSISTANT_ROUTE_EXCLUDED');
  }
  writeFileSync(routesPath, JSON.stringify(routesConfig, null, 2) + '\n');
  console.log('ASSISTANT_CLOUDFLARE_ROUTES=READY');

  run(npmBin, ['run', 'build'], { cwd: worktree });

  // Materialize the Assistant public role route from the proven System Admin route.
  const assistantSourceDir = join(worktree, 'functions/system-admin');
  const assistantTargetDir = join(worktree, 'functions/assistant');
  rmSync(assistantTargetDir, { recursive: true, force: true });
  cpSync(assistantSourceDir, assistantTargetDir, { recursive: true });
  for (const relativePath of ['[[path]].js', 'authorize/prepare.js', 'authorize/complete.js']) {
    const assistantPath = join(assistantTargetDir, relativePath);
    const assistantSource = readFileSync(assistantPath, 'utf8');
    if (!assistantSource.includes('system-admin')) {
      throw new Error(`ASSISTANT_ROUTE_SOURCE_MISMATCH:${relativePath}`);
    }
    writeFileSync(assistantPath, assistantSource.replaceAll('system-admin', 'assistant'));
  }

  const transportPath = join(worktree, 'functions/_mcp_transport.js');
  let transportSource = readFileSync(transportPath, 'utf8');
  transportSource = transportSource
    .replace("'rail-logistics-pilot','system-admin']);", "'rail-logistics-pilot','system-admin','assistant']);")
    .replace("'rail-logistics-pilot']);", "'rail-logistics-pilot','system-admin','assistant']);")
    .replaceAll('rail-logistics-pilot|rail-logistics|system-admin)', 'rail-logistics-pilot|rail-logistics|system-admin|assistant)')
    .replace(
      "  const path=pathname.slice(prefix.length)||'/';\n  if(!allowedRolePath(path))return json({error:'NOT_FOUND'},404,corsFor(request));",
      "  const path=pathname.slice(prefix.length)||'/';\n  const relativeProtectedDiscovery=path==='/.well-known/oauth-protected-resource'||path==='/mcp/.well-known/oauth-protected-resource';\n  const relativeAuthorizationDiscovery=path==='/.well-known/oauth-authorization-server'||path==='/mcp/.well-known/oauth-authorization-server';\n  if(relativeProtectedDiscovery||relativeAuthorizationDiscovery){\n    if(request.method!=='GET')return json({error:'METHOD_NOT_ALLOWED'},405,{allow:'GET, OPTIONS',...corsFor(request)});\n    return relativeProtectedDiscovery\n      ? json(protectedResourceMetadata(segment),200,corsFor(request))\n      : json(authorizationServerMetadata(segment),200,corsFor(request));\n  }\n  if(!allowedRolePath(path))return json({error:'NOT_FOUND'},404,corsFor(request));"
    );
  if (!transportSource.includes("'assistant'")) {
    throw new Error('ASSISTANT_TRANSPORT_MATERIALIZATION_FAILED');
  }
  if (!transportSource.includes("'system-admin','assistant'")) {
    throw new Error('SYSTEM_ADMIN_COORDINATE_SCOPE_MATERIALIZATION_FAILED');
  }
  if (!transportSource.includes("/mcp/.well-known/oauth-protected-resource") || !transportSource.includes("/mcp/.well-known/oauth-authorization-server")) {
    throw new Error('ASSISTANT_RELATIVE_DISCOVERY_MATERIALIZATION_FAILED');
  }
  if (!transportSource.includes("relativeProtectedDiscovery") || !transportSource.includes("allow:'GET, OPTIONS'")) {
    throw new Error('ASSISTANT_RELATIVE_DISCOVERY_METHOD_GATE_MATERIALIZATION_FAILED');
  }
  writeFileSync(transportPath, transportSource);

  for (const sharedPath of ['functions/_mcp_consent_bridge.js', 'functions/_mcp_oauth_token_bridge.js']) {
    const path = join(worktree, sharedPath);
    let source = readFileSync(path, 'utf8');
    source = source.replace("'rail-logistics-pilot','system-admin']);", "'rail-logistics-pilot','system-admin','assistant']);");
    if (!source.includes("'assistant'")) {
      throw new Error(`ASSISTANT_SHARED_ROUTE_MATERIALIZATION_FAILED:${sharedPath}`);
    }
    writeFileSync(path, source);
  }

  const builtRoutesPath = join(worktree, 'dist', '_routes.json');
  const builtRoutes = JSON.parse(readFileSync(builtRoutesPath, 'utf8'));
  if (!Array.isArray(builtRoutes.include) || !builtRoutes.include.includes('/assistant/*')) {
    throw new Error('ASSISTANT_DEPLOYED_ROUTE_MISSING');
  }

  const builtDist = join(worktree, 'dist');
  const builtFunctions = join(worktree, 'functions');
  if (!existsSync(builtDist)) throw new Error('PAYMENTS_V7_CLOUDFLARE_DIST_MISSING');
  if (!existsSync(builtFunctions)) throw new Error('PAYMENTS_V7_CLOUDFLARE_FUNCTIONS_MISSING');

  rmSync(join(ROOT, 'dist'), { recursive: true, force: true });
  cpSync(builtDist, join(ROOT, 'dist'), { recursive: true });

  rmSync(join(ROOT, 'functions'), { recursive: true, force: true });
  cpSync(builtFunctions, join(ROOT, 'functions'), { recursive: true });

  console.log('PAYMENTS_V7_CLOUDFLARE_BUILD=READY');
} finally {
  if (worktreeAdded) {
    try {
      run('git', ['worktree', 'remove', '--force', worktree]);
    } catch {
      // The Cloudflare build result has already been materialized in ROOT.
    }
  }
  rmSync(tempParent, { recursive: true, force: true });
}
