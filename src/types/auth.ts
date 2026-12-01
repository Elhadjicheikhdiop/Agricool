import { CollectionBatch, DatabaseState, SiteRecord } from './database';
import { KoboImportedForm } from './kobo';

export type AppRole = 'directeur_projet' | 'responsable_zone';

export interface RolePermissions {
  scope: 'all' | 'zone';
  canAccessSettings: boolean;
  canManageSites: boolean;
  canDeleteRecords: boolean;
  canValidateBatches: boolean;
  canManageKoboForms: boolean;
  canResetDatabase: boolean;
  canExportAll: boolean;
}

export interface AppUserSession {
  id: string;
  role: AppRole;
  roleLabel: string;
  displayName: string;
  assignedSiteId: string | null;
  assignedSiteName: string | null;
  assignedRegion: string | null;
  permissions: RolePermissions;
}

export const DIRECTOR_PERMISSIONS: RolePermissions = {
  scope: 'all',
  canAccessSettings: true,
  canManageSites: true,
  canDeleteRecords: true,
  canValidateBatches: true,
  canManageKoboForms: true,
  canResetDatabase: true,
  canExportAll: true,
};

export const ZONE_MANAGER_PERMISSIONS: RolePermissions = {
  scope: 'zone',
  canAccessSettings: false,
  canManageSites: false,
  canDeleteRecords: false,
  canValidateBatches: false,
  canManageKoboForms: false,
  canResetDatabase: false,
  canExportAll: false,
};

export const ROLE_SESSION_STORAGE_KEY = 'agristock_active_session_v1';
const LEGACY_ROLE_SESSION_STORAGE_KEY = 'africool_active_session_v1';

export function buildAvailableProfiles(sites: SiteRecord[]): AppUserSession[] {
  const director: AppUserSession = {
    id: 'role-directeur-projet',
    role: 'directeur_projet',
    roleLabel: 'Directeur de projet',
    displayName: 'Direction AgriStock',
    assignedSiteId: null,
    assignedSiteName: 'Tous les sites pilotes',
    assignedRegion: 'National',
    permissions: DIRECTOR_PERMISSIONS,
  };

  const zoneManagers: AppUserSession[] = sites.map((site) => ({
    id: `role-zone-${site.id}`,
    role: 'responsable_zone',
    roleLabel: 'Responsable de zone',
    displayName: site.coordinateur || `Responsable ${site.nom}`,
    assignedSiteId: site.id,
    assignedSiteName: site.nom,
    assignedRegion: site.region,
    permissions: ZONE_MANAGER_PERMISSIONS,
  }));

  return [director, ...zoneManagers];
}

export function loadStoredSession(
  sites: SiteRecord[]
): AppUserSession | null {
  try {
    const rawId =
      sessionStorage.getItem(ROLE_SESSION_STORAGE_KEY) ||
      localStorage.getItem(ROLE_SESSION_STORAGE_KEY) ||
      sessionStorage.getItem(LEGACY_ROLE_SESSION_STORAGE_KEY) ||
      localStorage.getItem(LEGACY_ROLE_SESSION_STORAGE_KEY);
    if (!rawId) return null;
    const profiles = buildAvailableProfiles(sites);
    return profiles.find((p) => p.id === rawId) ?? null;
  } catch {
    return null;
  }
}

export function saveStoredSession(session: AppUserSession | null): void {
  try {
    if (!session) {
      sessionStorage.removeItem(ROLE_SESSION_STORAGE_KEY);
      localStorage.removeItem(ROLE_SESSION_STORAGE_KEY);
    } else {
      sessionStorage.setItem(ROLE_SESSION_STORAGE_KEY, session.id);
      localStorage.setItem(ROLE_SESSION_STORAGE_KEY, session.id);
    }
  } catch {
    // ignore storage errors
  }
}

export function filterDatabaseForSession(
  db: DatabaseState,
  session: AppUserSession
): DatabaseState {
  if (session.permissions.scope === 'all' || !session.assignedSiteId) {
    return db;
  }
  const siteId = session.assignedSiteId;
  return {
    sites: db.sites.filter((s) => s.id === siteId),
    productions: db.productions.filter((r) => !r.site_id || r.site_id === siteId),
    organisations: db.organisations.filter((r) => !r.site_id || r.site_id === siteId),
    pertes: db.pertes.filter((r) => !r.site_id || r.site_id === siteId),
    prix: db.prix.filter((r) => !r.site_id || r.site_id === siteId),
    formations: db.formations.filter((r) => !r.site_id || r.site_id === siteId),
    alertes: db.alertes.filter((a) => !a.site_id || a.site_id === siteId),
    journal: db.journal.filter((j) => !j.site_id || j.site_id === siteId),
    dictionnaire: db.dictionnaire,
  };
}

export function filterKoboFormsForSession(
  forms: KoboImportedForm[],
  session: AppUserSession
): KoboImportedForm[] {
  if (session.permissions.scope === 'all' || !session.assignedSiteId) {
    return forms;
  }
  const siteId = session.assignedSiteId;
  const siteName = (session.assignedSiteName ?? '').toLowerCase();

  return forms.map((form) => ({
    ...form,
    submissions: form.submissions.filter((sub) => {
      if (sub.linkedSiteId) return sub.linkedSiteId === siteId;
      if (sub.linkedSiteName && siteName) {
        return sub.linkedSiteName.toLowerCase() === siteName;
      }
      if (sub.submittedBy && sub.submittedBy === session.displayName) {
        return true;
      }
      // Show imported submissions that don't have a specific site restriction
      return !sub.linkedSiteId && !sub.linkedSiteName;
    }),
  }));
}

export function filterBatchesForSession(
  batches: CollectionBatch[],
  session: AppUserSession
): CollectionBatch[] {
  if (session.permissions.scope === 'all' || !session.assignedSiteId) {
    return batches;
  }
  const siteId = session.assignedSiteId;
  const siteName = (session.assignedSiteName ?? '').toLowerCase();

  return batches.filter((b) => {
    if (b.siteId) return b.siteId === siteId;
    if (b.zoneName && siteName) {
      return b.zoneName.toLowerCase().includes(siteName);
    }
    return b.submittedBy === session.displayName || !b.siteId;
  });
}
