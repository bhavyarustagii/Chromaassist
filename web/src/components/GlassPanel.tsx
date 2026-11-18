import type { ComponentPropsWithoutRef } from 'react'

export default function GlassPanel({ className = '', ...rest }: ComponentPropsWithoutRef<'div'>) {
  return <div className={`glass ${className}`} {...rest} />
}
