import { useEffect, useState } from 'react';
import { UserCircle } from 'lucide-react';

interface UserAvatarProps {
  avatar: string;
  imageSrc?: string | null;
  alt?: string;
  className?: string;
}

export function UserAvatar({
  avatar,
  imageSrc,
  alt = '用户头像',
  className = 'h-12 w-12 rounded-2xl text-2xl'
}: UserAvatarProps) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [imageSrc]);

  if (imageSrc && !imgFailed && imageSrc.startsWith('data:image/')) {
    return (
      <img
        src={imageSrc}
        alt={alt}
        onError={() => setImgFailed(true)}
        className={`shrink-0 border object-cover ${className}`}
        style={{ borderColor: 'var(--border-glow)' }}
      />
    );
  }

  return (
    <div
      className={`flex shrink-0 items-center justify-center border ${className}`}
      style={{ borderColor: 'var(--border-glow)', background: 'var(--bg-elevated)' }}
    >
      {avatar || <UserCircle className="h-6 w-6" />}
    </div>
  );
}
