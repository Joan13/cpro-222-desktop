import { memo } from 'react';
import { MapPin, Shield } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAppSelector } from '../../store/app/hooks';
import { selectUser } from '../../store/reducers/userSlice';
import type { TBusinessUser } from '../../types/types';
import { resolveUserDisplayLabel } from '../../utils/userDisplay';
import { YambiAvatar, YambiBadge } from '../ui/YambiCard';
import { TextSmallYambi, YambiText } from '../ui/YambiText';

interface StaffRowItemProps {
  member: TBusinessUser;
  salesPointName?: string;
  onSelect?: (member: TBusinessUser) => void;
}

const getRoleLabelKey = (level: number): string => {
  if (level === 1) return 'owner';
  if (level === 2) return 'salesforce_manager';
  return 'sale_operator';
};

export const StaffRowItem = memo(function StaffRowItem({
  member,
  salesPointName,
  onSelect,
}: StaffRowItemProps) {
  const { t } = useTranslation();
  const currentUser = useAppSelector(selectUser);
  const isBlocked = Number(member.active) === 0;
  const rawIdent = member.user_id || member.phone_number || '';
  const displayPhone = resolveUserDisplayLabel(rawIdent, {
    currentUser,
    staffList: [member],
    fallbackName: member.user_names,
  });
  const roleTone =
    member.level === 1 ? 'primary' : member.level === 2 ? 'success' : 'default';

  return (
    <div
      onClick={onSelect ? () => onSelect(member) : undefined}
      className={`py-3.5 flex items-center justify-between gap-4 ${
        onSelect ? 'cursor-pointer hover:opacity-85 transition-opacity' : ''
      } ${isBlocked ? 'opacity-65' : ''}`}
    >
      <div className="flex items-center gap-3 min-w-0">
        <YambiAvatar name={member.user_names || displayPhone} size="sm" />
        <div className="min-w-0 flex flex-col gap-0.5">
          <YambiText
            size="normal"
            weight="semibold"
            text={member.user_names || displayPhone}
            numberLines={1}
          />
          <div className="flex items-center gap-2 flex-wrap">
            <TextSmallYambi
              className="font-mono"
              text={displayPhone}
              numberLines={1}
            />
            {salesPointName && member.level !== 1 && (
              <span
                className="inline-flex items-center gap-1 text-[11px]"
                style={{ color: 'var(--yambi-gray)' }}
              >
                <MapPin className="w-3 h-3" />
                <span className="truncate max-w-[160px]">{salesPointName}</span>
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="flex items-center gap-1.5 shrink-0 flex-wrap justify-end">
        {isBlocked && <YambiBadge tone="error">{t('blocked')}</YambiBadge>}
        <YambiBadge tone={roleTone}>
          <Shield className="w-3 h-3" />
          <span>{t(getRoleLabelKey(member.level))}</span>
        </YambiBadge>
      </div>
    </div>
  );
});

export default StaffRowItem;
