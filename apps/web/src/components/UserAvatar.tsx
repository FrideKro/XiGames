import { useEffect, useState } from 'react';
import { UserCircle } from 'lucide-react';
import { useAvatarStore } from '../stores/avatarStore';

interface UserAvatarProps {
  avatar: string;
  userId?: string | null;
  imageSrc?: string | null;
  alt?: string;
  className?: string;
  inline?: boolean;
}

export function UserAvatar({
  avatar,
  userId,
  imageSrc,
  alt = '用户头像',
  className = 'h-12 w-12 rounded-2xl text-2xl',
  inline = false
}: UserAvatarProps) {
  const cachedSrc = useAvatarStore((s) => (userId ? (s.cache[userId]?.src ?? null) : null));
  const resolvedSrc = imageSrc !== undefined ? imageSrc : cachedSrc;
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [resolvedSrc]);

  const layoutClass = inline ? 'inline-block align-middle' : 'block';
  const flexClass = inline ? 'inline-flex align-middle' : 'flex';

  if (resolvedSrc && !imgFailed && resolvedSrc.startsWith('data:image/')) {
    return (
      <img
        src={resolvedSrc}
        alt={alt}
        onError={() => setImgFailed(true)}
        className={`${layoutClass} shrink-0 border object-cover ${className}`}
        style={{ borderColor: 'var(--border-glow)' }}
      />
    );
  }

  const Tag = inline ? 'span' : 'div';
  return (
    <Tag
      className={`${flexClass} shrink-0 items-center justify-center border ${className}`}
      style={{ borderColor: 'var(--border-glow)', background: 'var(--bg-elevated)' }}
    >
      {avatar || <UserCircle className="h-[65%] w-[65%]" />}
    </Tag>
  );
}
