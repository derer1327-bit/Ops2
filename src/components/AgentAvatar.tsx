import {useState} from 'react';

interface AgentAvatarProps {
  name: string;
  src?: string;
  size?: 'xs' | 'sm' | 'md';
}

export function AgentAvatar({name, src, size = 'sm'}: AgentAvatarProps) {
  const [failed, setFailed] = useState(false);

  const dims =
    size === 'xs' ? 'w-5 h-5 text-[10px]' : size === 'md' ? 'w-9 h-9 text-xs' : 'w-7 h-7 text-[11px]';

  const initials = name
    .split(' ')
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  if (!src || failed) {
    return (
      <span
        className={`${dims} inline-flex items-center justify-center rounded-md bg-slate-100 border border-slate-200/80 text-[#0B1120] font-semibold shrink-0 select-none`}
        title={name}
      >
        {initials}
      </span>
    );
  }

  return (
    <img
      src={src}
      alt={name}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${dims} rounded-md object-cover bg-slate-100 ring-1 ring-slate-200/80 shrink-0`}
    />
  );
}
