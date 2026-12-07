import type { ComponentPropsWithoutRef, ReactNode } from 'react'
import type { OperatorClass } from '../../shared/operator'
import ClassIcon from './ClassIcon'
import './ClassPickerOption.css'

export default function ClassPickerOption({
  operatorClass,
  label = operatorClass,
  icon,
  children,
  className = '',
  ...props
}: Omit<ComponentPropsWithoutRef<'button'>, 'children'> & {
  operatorClass: OperatorClass
  label?: string
  icon?: ReactNode
  children?: ReactNode
}): React.JSX.Element {
  return (
    <button
      type="button"
      className={`operator-selector-option class-picker-option ${className}`.trim()}
      {...props}
    >
      {icon ? (
        <span className="class-picker-thumbnail class-picker-thumbnail--subclass">{icon}</span>
      ) : (
        <ClassIcon operatorClass={operatorClass} className="class-picker-thumbnail" />
      )}
      <span className="operator-selector-copy">
        <strong>{label}</strong>
      </span>
      {children}
    </button>
  )
}
