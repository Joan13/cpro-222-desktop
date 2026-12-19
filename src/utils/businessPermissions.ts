import type { BusinessSectionId } from '../modules/registry';
import type { TBusiness, TBusinessUser, TUser } from '../types/types';

export type EffectiveBusinessRole =
  | 'admin'
  | 'owner'
  | 'manager'
  | 'cashier'
  | 'revoked';

export interface BusinessPermissions {
  role: EffectiveBusinessRole;
  isRevoked: boolean;
  assignedSalesPointId: string | null;
  canSwitchSalesPoint: boolean;
  canViewOverview: boolean;
  canUsePos: boolean;
  canEditArticles: boolean;
  canDeleteSales: boolean;
  canManageInventory: boolean;
  canManageExpenses: boolean;
  canViewDeletedExpenses: boolean;
  canViewReports: boolean;
  canManageStaff: boolean;
  canManageBusiness: boolean;
  canManageSubscriptions: boolean;
  canManageCatalogs: boolean;
  canViewSection: (section: BusinessSectionId) => boolean;
}

/**
 * Resolves exact UI & action permissions for the logged-in user on the active business,
 * aligned with Yambi Mobile (`level`: 1=Owner, 2=Manager, 3=Cashier; `user_level=2`=System Admin).
 */
export const resolveBusinessPermissions = (
  user: Pick<TUser, 'user_id' | 'phone_number' | 'user_level'>,
  business: TBusiness | null | undefined,
  staffList: TBusinessUser[]
): BusinessPermissions => {
  const myKeys = new Set(
    [user.phone_number, user.user_id].map((v) => String(v || '').trim()).filter(Boolean)
  );

  const build = (
    role: EffectiveBusinessRole,
    assignedSalesPointId: string | null = null
  ): BusinessPermissions => {
    const isRevoked = role === 'revoked';
    const isAdminOrOwner = role === 'admin' || role === 'owner';
    const isManager = role === 'manager';
    const isCashier = role === 'cashier';

    const canViewOverview = isAdminOrOwner || isManager;
    const canUsePos = !isRevoked;
    const canEditArticles = isAdminOrOwner || isManager;
    const canDeleteSales = isAdminOrOwner;
    const canManageInventory = isAdminOrOwner || isManager;
    const canManageExpenses = isAdminOrOwner || isManager;
    const canViewDeletedExpenses = isAdminOrOwner;
    const canViewReports = isAdminOrOwner || isManager;
    const canManageStaff = isAdminOrOwner || isManager;
    const canManageBusiness = isAdminOrOwner;
    const canManageSubscriptions = isAdminOrOwner;
    const canManageCatalogs = isAdminOrOwner || isManager;

    const canViewSection = (section: BusinessSectionId): boolean => {
      if (isRevoked) return false;
      switch (section) {
        case 'overview':
          return canViewOverview;
        case 'pos':
        case 'sales':
        case 'reservations':
        case 'articles':
          return !isRevoked;
        case 'inventory':
          return canManageInventory;
        case 'expenses':
          return canManageExpenses;
        case 'reports':
          return canViewReports;
        case 'staff':
          return canManageStaff;
        case 'catalogs':
          return canManageCatalogs;
        case 'subscriptions':
          return canManageSubscriptions;
        case 'businesses':
          return isAdminOrOwner || isManager;
        default:
          return !isCashier && !isRevoked;
      }
    };

    return {
      role,
      isRevoked,
      assignedSalesPointId,
      canSwitchSalesPoint: isAdminOrOwner,
      canViewOverview,
      canUsePos,
      canEditArticles,
      canDeleteSales,
      canManageInventory,
      canManageExpenses,
      canViewDeletedExpenses,
      canViewReports,
      canManageStaff,
      canManageBusiness,
      canManageSubscriptions,
      canManageCatalogs,
      canViewSection,
    };
  };

  if (user.user_level === 2) {
    return build('admin', null);
  }

  if (business?.business_owner && myKeys.has(business.business_owner.trim())) {
    return build('owner', null);
  }

  const membership = staffList.find(
    (s) =>
      (s.user_id && myKeys.has(s.user_id.trim())) ||
      (s.phone_number && myKeys.has(s.phone_number.trim()))
  );

  if (!membership) {
    // No explicit business_users row (e.g. newly created local business) -> owner default
    return build('owner', null);
  }

  if (membership.active !== undefined && membership.active !== 1) {
    return build('revoked', null);
  }

  if (membership.level === 1) {
    return build('owner', null);
  }
  if (membership.level === 2) {
    return build('manager', membership.sales_point_id || null);
  }
  return build('cashier', membership.sales_point_id || null);
};
