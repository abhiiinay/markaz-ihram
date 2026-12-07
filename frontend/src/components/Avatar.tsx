import { useState } from 'react'

type Props = {
  name: string
  photoUrl?: string | null
  className?: string
  /** Size of the initials, for bigger avatars. */
  textClass?: string
}

/** A round profile photo, or the person's initials when there is none. */
export default function Avatar({ name, photoUrl, className = 'size-9', textClass = 'text-xs' }: Props) {
  const [failed, setFailed] = useState(false)
  const initials =
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join('') || '?'

  if (photoUrl && !failed) {
    return (
      <img
        src={photoUrl}
        alt=""
        onError={() => setFailed(true)}
        className={`${className} shrink-0 rounded-full object-cover`}
      />
    )
  }
  return (
    <span
      aria-hidden="true"
      className={`${className} flex shrink-0 items-center justify-center rounded-full bg-accent font-semibold text-accent-foreground ${textClass}`}
    >
      {initials}
    </span>
  )
}
