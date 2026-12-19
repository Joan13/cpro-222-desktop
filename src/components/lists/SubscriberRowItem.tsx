import { memo } from 'react';
import { getDateFormat, resolveProfileImageUrl } from '../../config/Constants';
import { formatUsername } from '../../utils/userDisplay';
import { YambiAvatar } from '../ui/YambiCard';
import { TextSmallYambi, YambiText } from '../ui/YambiText';

export interface TBusinessSubscriber {
  _id?: string;
  user_id?: string;
  phone_number?: string;
  user_names?: string;
  username?: string;
  user_profile?: string;
  createdAt?: string;
}

interface SubscriberRowItemProps {
  subscriber: TBusinessSubscriber;
  lang: string;
}

export const SubscriberRowItem = memo(function SubscriberRowItem({
  subscriber,
  lang,
}: SubscriberRowItemProps) {
  const displayName =
    subscriber.user_names ||
    formatUsername(subscriber.username) ||
    subscriber.phone_number ||
    'Yambi';
  const usernameTag = formatUsername(subscriber.username);
  const avatarUrl = resolveProfileImageUrl(subscriber.user_profile);

  return (
    <div className="py-3 flex items-center justify-between gap-3">
      <div className="flex items-center gap-3 min-w-0">
        <YambiAvatar src={avatarUrl} name={displayName} size="md" />
        <div className="min-w-0 flex flex-col">
          <YambiText size="normal" weight="semibold" text={displayName} numberLines={1} />
          <TextSmallYambi
            text={usernameTag || subscriber.phone_number || ''}
            numberLines={1}
          />
        </div>
      </div>
      {subscriber.createdAt && (
        <TextSmallYambi
          className="shrink-0"
          text={getDateFormat(subscriber.createdAt, lang, 1)}
        />
      )}
    </div>
  );
});

export default SubscriberRowItem;
