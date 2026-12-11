import type { ReactNode } from 'react';

interface ModulePageHeaderProps {
  icon: ReactNode;
  section: string;
  title: string;
  description: string;
  titleAccessory?: ReactNode;
  actions?: ReactNode;
}

export function ModulePageHeader({
  icon,
  section,
  title,
  description,
  titleAccessory,
  actions,
}: ModulePageHeaderProps) {
  return (
    <header className="sn-module-page-header">
      <div className="sn-module-page-copy">
        <div className="sn-module-page-eyebrow">
          <span className="sn-module-page-icon" aria-hidden="true">{icon}</span>
          <span>{section}</span>
        </div>
        <h1 className="flex flex-wrap items-center gap-2">
          {title}
          {titleAccessory && (
            <span className="sn-module-page-title-accessory" aria-hidden="true">
              {titleAccessory}
            </span>
          )}
        </h1>
        <p>{description}</p>
      </div>
      {actions && <div className="sn-module-page-actions">{actions}</div>}
    </header>
  );
}
