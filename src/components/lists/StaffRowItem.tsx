import { memo } from 'react';
import { Shield } from 'lucide-react';
import type { TBusinessUser } from '../../types/types';
import { YambiAvatar, YambiBadge } from '../ui/YambiCard';
import { TextSmallYambi, YambiText } from '../ui/YambiText';

interface StaffRowItemProps {
  member: TBusinessUser;
  onSelect?: (member: TBusinessUser) => void;
}

export const StaffRowItem = memo(function StaffRowItem({
  member,
  onSelect,
}: StaffRowItemProps) {
  const tone =
    member.level >= 3 ? 'primary' : member.level === 2 ? 'success' : 'default';

  return (
    <div
      onClick={onSelect ? () => onSelect(member) : undefined}
      className={`py-3 flex items-center justify-between gap-4 ${
        onSelect ? 'cursor-pointer hover:opacity-85 transition-opacity' : ''
      }`}
    >
      <div className="flex items-center gap-3 min-w-0">
        <YambiAvatar name={member.user_names || member.user_id} size="sm" />
        <div className="min-w-0 flex flex-col">
          <YambiText
            size="normal"
            weight="semibold"
            text={member.user_names || member.user_id}
            numberLines={1}
          />
          <TextSmallYambi
            text={member.phone_number || member.user_id}
            numberLines={1}
          />
        </div>
      </div>

      <YambiBadge tone={tone}>
        <Shield className="w-3 h-3" />
        <span>L{member.level}</span>
      </YambiBadge>
    </div>
  );
});

export default StaffRowItem;
