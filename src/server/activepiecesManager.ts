import { db } from '../db/index.ts';
import { integrations, auditLogs } from '../db/schema.ts';
import { eq, desc, or, like } from 'drizzle-orm';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { execFile } from 'child_process';
import util from 'util';

const execFilePromise = util.promisify(execFile);

const SAFE_PACKAGE_NAME_REGEX = /^@activepieces\/piece-[a-z0-9-]+$/;
const SAFE_LEGACY_PACKAGE_NAME_REGEX = /^[a-z0-9-_]+$/;
const SAFE_VERSION_REGEX = /^([0-9]+\.[0-9]+\.[0-9]+(-[a-zA-Z0-9.]+)?|latest)$/;

function isValidPackageName(pkg: string): boolean {
  if (!pkg || typeof pkg !== 'string' || pkg.length > 100) return false;
  return SAFE_PACKAGE_NAME_REGEX.test(pkg) || SAFE_LEGACY_PACKAGE_NAME_REGEX.test(pkg);
}

function isValidPackageVersion(ver: string): boolean {
  if (!ver || typeof ver !== 'string' || ver.length > 30) return false;
  return SAFE_VERSION_REGEX.test(ver);
}

export interface BuiltinPieceInfo {
  name: string;
  shortName: string;
  id: string;
  displayName: string;
  version: string;
  logoUrl: string;
  description: string;
  categories: string[];
  actionsCount: number;
  triggersCount: number;
  actions: any;
  triggers: any;
  auth: any;
}

interface ActivepiecesSummaryPiece {
  id?: string;
  name: string;
  displayName: string;
  logoUrl?: string;
  description?: string;
  version?: string;
  actions?: number | Record<string, any>;
  triggers?: number | Record<string, any>;
  auth?: any;
  categories?: string[];
  packageType?: string;
  pieceType?: string;
}

// In-memory catalog cache (1 hour expiration)
let catalogCache: ActivepiecesSummaryPiece[] | null = null;
let catalogCacheTimestamp = 0;
const CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour

export function mapCategory(categories?: string[]): string {
  if (!categories || categories.length === 0) return 'Productivity';
  const c = (categories[0] || '').toUpperCase();
  if (c.includes('COMMUNICATION') || c.includes('CHAT') || c.includes('MESSAG')) return 'Communication';
  if (c.includes('AI') || c.includes('ARTIFICIAL') || c.includes('MODEL') || c.includes('INTELLIGENCE')) return 'AI & Models';
  if (c.includes('DEVELOPER') || c.includes('DEVOPS') || c.includes('GIT') || c.includes('CODE')) return 'Developer & DevOps';
  if (c.includes('CRM') || c.includes('COMMERCE') || c.includes('PAYMENT') || c.includes('ACCOUNTING') || c.includes('SALES')) return 'CRM & Payments';
  if (c.includes('MARKETING') || c.includes('SOCIAL') || c.includes('AD') || c.includes('ANALYTICS')) return 'Marketing & Social';
  if (c.includes('CUSTOMER') || c.includes('SUPPORT') || c.includes('HELPDESK')) return 'Customer Support';
  if (c.includes('PRODUCTIVITY') || c.includes('DOCUMENT') || c.includes('TASK') || c.includes('PROJECT') || c.includes('SPREADSHEET')) return 'Productivity';
  return 'Productivity';
}

export function mapAuthToFields(auth: any): any[] {
  const fields: any[] = [];
  if (!auth) {
    return [];
  }

  const authList = Array.isArray(auth) ? auth : [auth];

  for (const a of authList) {
    if (a.type === 'CUSTOM_AUTH' && a.props && typeof a.props === 'object') {
      for (const [key, prop] of Object.entries<any>(a.props)) {
        const isSecret = prop.type === 'SECRET_TEXT' || 
          key.toLowerCase().includes('token') || 
          key.toLowerCase().includes('key') || 
          key.toLowerCase().includes('secret') || 
          key.toLowerCase().includes('password');

        fields.push({
          id: key,
          label: prop.displayName || key,
          type: isSecret ? 'password' : 'text',
          required: prop.required !== false,
          placeholder: prop.displayName ? `Enter ${prop.displayName}` : undefined,
          help: prop.description || undefined
        });
      }
    } else if (a.type === 'SECRET_TEXT') {
      fields.push({
        id: 'apiKey',
        label: a.displayName || 'API Key / Secret Token',
        type: 'password',
        required: true,
        help: a.description || 'Enter the secret authentication token.'
      });
    } else if (a.type === 'BASIC_AUTH') {
      fields.push(
        { id: 'username', label: 'Username', type: 'text', required: true, help: 'Username for authentication.' },
        { id: 'password', label: 'Password / Token', type: 'password', required: true, help: 'Password or API token.' }
      );
    } else if (a.type === 'OAUTH2') {
      fields.push({
        id: 'accessToken',
        label: `${a.displayName || 'OAuth'} Access Token / Bearer Token`,
        type: 'password',
        required: true,
        help: a.description || 'Provide OAuth Access Token or Bearer Token credentials.'
      });
    }
  }

  if (fields.length === 0) {
    fields.push({
      id: 'apiKey',
      label: 'API Key / Connection Secret',
      type: 'password',
      required: true,
      help: 'Authentication credential required by this integration.'
    });
  }

  return fields;
}

export function generatePieceId(pieceName: string): string {
  const clean = pieceName
    .replace(/^@activepieces\/piece-/, '')
    .replace(/^piece-/, '')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .toLowerCase();
  return `ap_${clean}`;
}

export function getPackageJsonActivepieces(): BuiltinPieceInfo[] {
  try {
    const pkgPath = path.join(process.cwd(), 'package.json');
    if (!fs.existsSync(pkgPath)) return [];
    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
    const allDeps = { ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) };
    const apDepEntries = Object.entries<string>(allDeps).filter(([k]) => k.startsWith('@activepieces/piece-'));

    const list: BuiltinPieceInfo[] = [];

    for (const [pkgName, ver] of apDepEntries) {
      const shortName = pkgName.replace('@activepieces/piece-', '');
      const id = generatePieceId(pkgName);
      let displayName = shortName
        .split('-')
        .map(w => w.charAt(0).toUpperCase() + w.slice(1))
        .join(' ');
      let version = String(ver).replace(/[\^~]/g, '');
      let logoUrl = `https://cdn.activepieces.com/pieces/${shortName}.png`;
      let description = `${displayName} integration powered by Activepieces`;
      let categories: string[] = ['Productivity'];
      let actionsCount = 0;
      let triggersCount = 0;
      let rawActions: any = {};
      let rawTriggers: any = {};
      let auth: any = null;

      try {
        const mod = require(pkgName);
        const exportKey = shortName.replace(/-([a-z0-9])/g, (_, g) => g.toUpperCase());
        const piece = mod[exportKey] || mod.default || mod[Object.keys(mod)[0]];
        if (piece) {
          if (piece.displayName) displayName = piece.displayName;
          if (piece.logoUrl) logoUrl = piece.logoUrl;
          if (piece.description) description = piece.description;
          if (piece.categories && Array.isArray(piece.categories)) categories = piece.categories;
          if (piece.auth) auth = piece.auth;
          if (piece.version) version = piece.version;

          rawActions = piece._actions || (typeof piece.actions === 'function' ? piece.actions() : piece.actions) || {};
          rawTriggers = piece._triggers || (typeof piece.triggers === 'function' ? piece.triggers() : piece.triggers) || {};
          actionsCount = Array.isArray(rawActions) ? rawActions.length : Object.keys(rawActions).length;
          triggersCount = Array.isArray(rawTriggers) ? rawTriggers.length : Object.keys(rawTriggers).length;
        }
      } catch (err: any) {
        // Fallback for require errors
      }

      list.push({
        name: pkgName,
        shortName,
        id,
        displayName,
        version,
        logoUrl,
        description,
        categories,
        actionsCount,
        triggersCount,
        actions: rawActions,
        triggers: rawTriggers,
        auth
      });
    }
    return list;
  } catch (err) {
    console.error('Error loading Activepieces packages from package.json:', err);
    return [];
  }
}

let hasBootstrapped = false;

export async function syncBuiltinActivepiecesToDatabase(): Promise<void> {
  if (hasBootstrapped) return;
  hasBootstrapped = true;

  try {
    const builtinPieces = getPackageJsonActivepieces();
    if (builtinPieces.length === 0) return;

    const existingInDb = await db.select().from(integrations);
    const existingMap = new Map<string, any>();
    for (const item of existingInDb) {
      existingMap.set(item.id, item);
      existingMap.set(item.type, item);
      existingMap.set(item.name.toLowerCase(), item);
    }

    for (const piece of builtinPieces) {
      const existing = existingMap.get(piece.id) || existingMap.get(piece.name);
      if (existing) {
        // Already registered; ensure non-destructive check
        continue;
      }

      const category = mapCategory(piece.categories);
      const fields = mapAuthToFields(piece.auth);

      // Map actions
      const mappedActions = Array.isArray(piece.actions) 
        ? piece.actions.map((a: any) => ({ id: a.name || a.id, name: a.displayName || a.name || a.id, description: a.description || '' }))
        : Object.entries<any>(piece.actions).map(([k, a]) => ({ id: k, name: a?.displayName || k, description: a?.description || '' }));

      const mappedTriggers = Array.isArray(piece.triggers)
        ? piece.triggers.map((t: any) => ({ id: t.name || t.id, name: t.displayName || t.name || t.id, description: t.description || '' }))
        : Object.entries<any>(piece.triggers).map(([k, t]) => ({ id: k, name: t?.displayName || k, description: t?.description || '' }));

      const mcpConfig = {
        isPublic: true,
        isBuiltin: true,
        source: 'activepieces',
        pieceName: piece.name,
        displayName: piece.displayName,
        version: piece.version,
        logoUrl: piece.logoUrl,
        actionsCount: piece.actionsCount,
        triggersCount: piece.triggersCount,
        actions: piece.actions,
        triggers: piece.triggers,
        auth: piece.auth || [],
        installedBy: 'system',
        installedAt: new Date().toISOString()
      };

      const defaultSchema = {
        fields,
        actions: mappedActions,
        triggers: mappedTriggers
      };

      try {
        await db.insert(integrations).values({
          id: piece.id,
          userId: 'system',
          name: piece.displayName,
          description: piece.description,
          category,
          type: piece.name,
          mcpConfig,
          defaultSchema
        });
      } catch (insertErr) {
        // Continue if duplicate
      }
    }
  } catch (err: any) {
    console.error('Error syncing built-in Activepieces to database:', err);
  }
}

export async function fetchActivepiecesCatalog(): Promise<ActivepiecesSummaryPiece[]> {
  const now = Date.now();
  if (catalogCache && (now - catalogCacheTimestamp < CACHE_TTL_MS)) {
    return catalogCache;
  }

  let cloudPieces: ActivepiecesSummaryPiece[] = [];

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);
    const res = await fetch('https://cloud.activepieces.com/api/v1/pieces', {
      headers: { 'Accept': 'application/json' },
      signal: controller.signal
    });
    clearTimeout(timeout);

    if (res.ok) {
      const text = await res.text();
      try {
        const data = JSON.parse(text);
        if (Array.isArray(data)) {
          cloudPieces = data;
        }
      } catch (parseErr) {
        console.warn('ActivePieces Cloud API returned non-JSON response:', text.slice(0, 100));
      }
    }
  } catch (err: any) {
    console.error('Failed to fetch from Activepieces Cloud API:', err.message);
  }

  // Ensure all built-in pieces from package.json are in the catalog list
  const builtinPieces = getPackageJsonActivepieces();
  const catalogMap = new Map<string, ActivepiecesSummaryPiece>();

  for (const cp of cloudPieces) {
    catalogMap.set(cp.name, cp);
    catalogMap.set(cp.name.replace('@activepieces/piece-', ''), cp);
  }

  for (const bp of builtinPieces) {
    if (!catalogMap.has(bp.name)) {
      catalogMap.set(bp.name, {
        name: bp.name,
        displayName: bp.displayName,
        logoUrl: bp.logoUrl,
        description: bp.description,
        version: bp.version,
        actions: bp.actionsCount,
        triggers: bp.triggersCount,
        auth: bp.auth,
        categories: bp.categories
      });
    }
  }

  catalogCache = Array.from(new Set(Array.from(catalogMap.values())));
  catalogCacheTimestamp = now;
  return catalogCache;
}

export async function fetchPieceDetails(pieceName: string): Promise<any> {
  try {
    const encoded = encodeURIComponent(pieceName);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);
    const res = await fetch(`https://cloud.activepieces.com/api/v1/pieces/${encoded}`, {
      headers: { 'Accept': 'application/json' },
      signal: controller.signal
    });
    clearTimeout(timeout);

    if (res.ok) {
      const text = await res.text();
      try {
        return JSON.parse(text);
      } catch {
        console.warn(`Could not parse JSON for piece ${pieceName}:`, text.slice(0, 100));
      }
    }
  } catch (err: any) {
    console.warn(`Could not fetch full details for piece ${pieceName} from cloud:`, err.message);
  }

  // Fallback to locally installed package metadata
  const builtinPieces = getPackageJsonActivepieces();
  const found = builtinPieces.find(p => p.name === pieceName || p.id === pieceName || p.shortName === pieceName || p.displayName.toLowerCase() === pieceName.toLowerCase());
  if (found) {
    return {
      name: found.name,
      displayName: found.displayName,
      logoUrl: found.logoUrl,
      description: found.description,
      version: found.version,
      categories: found.categories,
      actions: found.actions,
      triggers: found.triggers,
      auth: found.auth
    };
  }

  return null;
}

export async function getInstalledActivepiecesMap(): Promise<Map<string, any>> {
  try {
    await syncBuiltinActivepiecesToDatabase();

    const installed = await db.select().from(integrations);
    const map = new Map<string, any>();
    
    // 1. First add from DB (skipping if uninstalled)
    for (const item of installed) {
      const cfg = (item.mcpConfig as any) || {};
      if (cfg.uninstalled === true) continue;

      if (cfg.source === 'activepieces' || item.id.startsWith('ap_') || item.type.startsWith('@activepieces/')) {
        map.set(item.type, item);
        map.set(item.id, item);
        map.set(item.name.toLowerCase(), item);
        if (cfg.pieceName) {
          map.set(cfg.pieceName, item);
        }
        if (cfg.displayName) {
          map.set(cfg.displayName.toLowerCase(), item);
        }
      }
    }

    // 2. Also check package.json packages to ensure they are present if not explicitly uninstalled
    const builtinPieces = getPackageJsonActivepieces();
    for (const bp of builtinPieces) {
      const dbMatch = installed.find(i => 
        i.id === bp.id || 
        i.type === bp.name || 
        i.name.toLowerCase() === bp.displayName.toLowerCase() ||
        i.name.toLowerCase() === bp.shortName.toLowerCase() ||
        (i.type && bp.name && i.type.toLowerCase() === bp.name.toLowerCase()) ||
        (i.name && bp.shortName && i.name.toLowerCase().includes(bp.shortName.toLowerCase()))
      );
      if (dbMatch && (dbMatch.mcpConfig as any)?.uninstalled === true) {
        // Admin explicitly uninstalled this piece
        continue;
      }

      if (!map.has(bp.name)) {
        const item = {
          id: bp.id,
          name: bp.displayName,
          description: bp.description,
          category: mapCategory(bp.categories),
          type: bp.name,
          mcpConfig: {
            isPublic: true,
            isBuiltin: true,
            source: 'activepieces',
            pieceName: bp.name,
            displayName: bp.displayName,
            version: bp.version,
            logoUrl: bp.logoUrl,
            actionsCount: bp.actionsCount,
            triggersCount: bp.triggersCount,
            installedAt: new Date().toISOString()
          }
        };
        map.set(bp.name, item);
        map.set(bp.id, item);
        map.set(bp.shortName, item);
        map.set(bp.displayName.toLowerCase(), item);
      }
    }

    return map;
  } catch (err) {
    console.error('Error fetching installed Activepieces map:', err);
    return new Map();
  }
}

export async function installActivepiecesPiece(
  pieceIdentifier: string, 
  adminUserId: string,
  providedPieceData?: any
): Promise<{ success: boolean; message: string; integration?: any }> {
  try {
    let fullPiece = providedPieceData;
    if (!fullPiece || !fullPiece.actions || typeof fullPiece.actions !== 'object') {
      const fetched = await fetchPieceDetails(pieceIdentifier);
      if (fetched) {
        fullPiece = fetched;
      }
    }

    // Fallback to catalog summary if full fetch failed
    if (!fullPiece) {
      const catalog = await fetchActivepiecesCatalog();
      fullPiece = catalog.find(p => p.name === pieceIdentifier || p.displayName.toLowerCase() === pieceIdentifier.toLowerCase());
    }

    if (!fullPiece) {
      return { success: false, message: `Could not find Activepieces piece "${pieceIdentifier}" in the registry.` };
    }

    const id = generatePieceId(fullPiece.name || pieceIdentifier);
    const category = mapCategory(fullPiece.categories);
    const fields = mapAuthToFields(fullPiece.auth);

    // Map actions
    const rawActions = fullPiece.actions && typeof fullPiece.actions === 'object' ? fullPiece.actions : {};
    const mappedActions = Object.entries<any>(rawActions).map(([key, action]) => ({
      id: key,
      name: action?.displayName || key,
      description: action?.description || (action?.aiMetadata?.description) || '',
      props: action?.props || {}
    }));

    // Map triggers
    const rawTriggers = fullPiece.triggers && typeof fullPiece.triggers === 'object' ? fullPiece.triggers : {};
    const mappedTriggers = Object.entries<any>(rawTriggers).map(([key, trigger]) => ({
      id: key,
      name: trigger?.displayName || key,
      description: trigger?.description || '',
      type: trigger?.type || 'WEBHOOK',
      props: trigger?.props || {}
    }));

    const actionsCount = mappedActions.length || (typeof fullPiece.actions === 'number' ? fullPiece.actions : 0);
    const triggersCount = mappedTriggers.length || (typeof fullPiece.triggers === 'number' ? fullPiece.triggers : 0);

    const mcpConfig = {
      isPublic: true,
      source: 'activepieces',
      pieceName: fullPiece.name,
      displayName: fullPiece.displayName,
      version: fullPiece.version || 'latest',
      logoUrl: fullPiece.logoUrl || `https://cdn.activepieces.com/pieces/${id.replace('ap_', '')}.png`,
      actionsCount,
      triggersCount,
      actions: rawActions,
      triggers: rawTriggers,
      auth: fullPiece.auth || [],
      installedBy: adminUserId,
      installedAt: new Date().toISOString(),
      uninstalled: false
    };

    const defaultSchema = {
      fields,
      actions: mappedActions,
      triggers: mappedTriggers
    };

    // Check if exists
    const existing = await db.select().from(integrations).where(
      or(
        eq(integrations.id, id),
        eq(integrations.type, fullPiece.name)
      )
    ).limit(1);

    if (existing.length > 0) {
      await db.update(integrations).set({
        name: fullPiece.displayName,
        description: fullPiece.description || `${fullPiece.displayName} integration powered by Activepieces`,
        category,
        type: fullPiece.name,
        mcpConfig,
        defaultSchema
      }).where(eq(integrations.id, existing[0].id));
    } else {
      await db.insert(integrations).values({
        id,
        userId: 'system',
        name: fullPiece.displayName,
        description: fullPiece.description || `${fullPiece.displayName} integration powered by Activepieces`,
        category,
        type: fullPiece.name,
        mcpConfig,
        defaultSchema
      });
    }

    // Insert audit log
    try {
      await db.insert(auditLogs).values({
        id: 'log_' + crypto.randomBytes(6).toString('hex'),
        userId: adminUserId,
        toolName: 'activepieces',
        action: 'INSTALL_ACTIVEPIECES_INTEGRATION',
        actor: 'admin',
        payload: {
          pieceName: fullPiece.name,
          displayName: fullPiece.displayName,
          version: fullPiece.version,
          actionsCount,
          triggersCount
        },
        status: 'SUCCESS'
      });
    } catch (auditErr) {
      console.warn('Failed to record audit log for piece install:', auditErr);
    }

    const pkgName = fullPiece.name;
    const pkgVersion = fullPiece.version || 'latest';

    if (!isValidPackageName(pkgName)) {
      return { success: false, message: `Installation blocked: invalid or insecure package name "${pkgName}".` };
    }
    if (!isValidPackageVersion(pkgVersion)) {
      return { success: false, message: `Installation blocked: invalid or insecure package version "${pkgVersion}".` };
    }

    try {
      console.log(`Installing NPM package ${pkgName}@${pkgVersion}...`);
      await execFilePromise('npm', ['install', `${pkgName}@${pkgVersion}`]);
      console.log(`Successfully installed NPM package ${pkgName}@${pkgVersion}`);
    } catch (npmErr: any) {
      console.error('Failed to install NPM package for Activepieces piece:', npmErr);
      // We still return success but maybe warn the user
    }

    return {
      success: true,
      message: `"${fullPiece.displayName}" installed successfully! It is now visible to all users across the platform.`,
      integration: {
        id,
        name: fullPiece.displayName,
        description: fullPiece.description,
        category,
        type: fullPiece.name,
        mcpConfig,
        defaultSchema
      }
    };
  } catch (error: any) {
    console.error('Failed to install Activepieces piece:', error);
    return { success: false, message: error.message || 'Failed to install piece' };
  }
}

export async function uninstallActivepiecesPiece(
  pieceIdentifier: string, 
  adminUserId: string
): Promise<{ success: boolean; message: string }> {
  try {
    const targetId = pieceIdentifier.startsWith('ap_') ? pieceIdentifier : generatePieceId(pieceIdentifier);
    catalogCache = null; // Invalidate in-memory catalog cache
    
    // Find target in DB (case-insensitive and matching name/type/id)
    const allIntegrations = await db.select().from(integrations);
    const existing = allIntegrations.filter(i => 
      i.id === targetId ||
      i.id === pieceIdentifier ||
      i.type === pieceIdentifier ||
      i.name === pieceIdentifier ||
      i.name.toLowerCase() === pieceIdentifier.toLowerCase() ||
      i.type.toLowerCase() === pieceIdentifier.toLowerCase() ||
      (pieceIdentifier.includes('pinecone') && (i.name.toLowerCase().includes('pinecone') || i.type.toLowerCase().includes('pinecone'))) ||
      (pieceIdentifier.includes('qdrant') && (i.name.toLowerCase().includes('qdrant') || i.type.toLowerCase().includes('qdrant')))
    );

    let removedName = pieceIdentifier;

    if (existing.length > 0) {
      for (const removed of existing) {
        removedName = removed.name;
        const cfg = (removed.mcpConfig as any) || {};
        cfg.uninstalled = true;
        cfg.uninstalledAt = new Date().toISOString();
        cfg.uninstalledBy = adminUserId;
        await db.update(integrations).set({ mcpConfig: cfg }).where(eq(integrations.id, removed.id));
      }
    }

    // Always ensure a system record with uninstalled=true exists
    const builtinPieces = getPackageJsonActivepieces();
    const found = builtinPieces.find(p => p.name === pieceIdentifier || p.id === targetId || p.shortName === pieceIdentifier || p.displayName.toLowerCase() === pieceIdentifier.toLowerCase() || p.name.toLowerCase().includes(pieceIdentifier.toLowerCase()));
    if (found) {
      removedName = found.displayName;
      const targetDbId = found.id;
      const alreadyInDb = allIntegrations.find(i => i.id === targetDbId || i.type === found.name);
      if (alreadyInDb) {
        const cfg = (alreadyInDb.mcpConfig as any) || {};
        cfg.uninstalled = true;
        cfg.uninstalledAt = new Date().toISOString();
        cfg.uninstalledBy = adminUserId;
        await db.update(integrations).set({ mcpConfig: cfg }).where(eq(integrations.id, alreadyInDb.id));
      } else {
        await db.insert(integrations).values({
          id: found.id,
          userId: 'system',
          name: found.displayName,
          description: found.description,
          category: mapCategory(found.categories),
          type: found.name,
          mcpConfig: {
            isPublic: true,
            isBuiltin: true,
            source: 'activepieces',
            pieceName: found.name,
            displayName: found.displayName,
            version: found.version,
            uninstalled: true,
            uninstalledAt: new Date().toISOString(),
            uninstalledBy: adminUserId
          }
        });
      }
    }

    // Direct removal from package.json if present
    try {
      const pkgPath = path.join(process.cwd(), 'package.json');
      if (fs.existsSync(pkgPath)) {
        const pkgData = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
        let modified = false;
        const targetPackage = pieceIdentifier.startsWith('@activepieces/') ? pieceIdentifier : `@activepieces/piece-${pieceIdentifier.replace(/^ap_/, '')}`;
        
        if (pkgData.dependencies) {
          for (const key of Object.keys(pkgData.dependencies)) {
            if (key === targetPackage || key.includes(pieceIdentifier.toLowerCase().replace(/^ap_/, ''))) {
              delete pkgData.dependencies[key];
              modified = true;
            }
          }
        }
        if (pkgData.devDependencies) {
          for (const key of Object.keys(pkgData.devDependencies)) {
            if (key === targetPackage || key.includes(pieceIdentifier.toLowerCase().replace(/^ap_/, ''))) {
              delete pkgData.devDependencies[key];
              modified = true;
            }
          }
        }
        if (modified) {
          fs.writeFileSync(pkgPath, JSON.stringify(pkgData, null, 2), 'utf8');
        }
      }
    } catch (fsErr) {
      console.warn('Failed to update package.json directly:', fsErr);
    }

    // Insert audit log
    try {
      await db.insert(auditLogs).values({
        id: 'log_' + crypto.randomBytes(6).toString('hex'),
        userId: adminUserId,
        toolName: 'activepieces',
        action: 'UNINSTALL_ACTIVEPIECES_INTEGRATION',
        actor: 'admin',
        payload: {
          pieceIdentifier,
          name: removedName
        },
        status: 'SUCCESS'
      });
    } catch (auditErr) {
      console.warn('Failed to record audit log for piece uninstall:', auditErr);
    }

    try {
      let pkgNameToUninstall = pieceIdentifier;
      if (existing.length > 0) {
        pkgNameToUninstall = existing[0].type;
      }
      if (!isValidPackageName(pkgNameToUninstall)) {
        return { success: false, message: `Uninstall blocked: invalid or insecure package name "${pkgNameToUninstall}".` };
      }
      console.log(`Uninstalling NPM package ${pkgNameToUninstall}...`);
      await execFilePromise('npm', ['uninstall', pkgNameToUninstall]);
      console.log(`Successfully uninstalled NPM package ${pkgNameToUninstall}`);
    } catch (npmErr: any) {
      console.error('Failed to uninstall NPM package for Activepieces piece:', npmErr);
    }

    return {
      success: true,
      message: `"${removedName}" uninstalled successfully and hidden from all users.`
    };
  } catch (error: any) {
    console.error('Failed to uninstall Activepieces piece:', error);
    return { success: false, message: error.message || 'Failed to uninstall piece' };
  }
}
