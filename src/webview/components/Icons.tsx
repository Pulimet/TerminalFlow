import React from 'react';

type IconProps = { size?: number };

const Svg: React.FC<IconProps & { children: React.ReactNode }> = ({ size = 14, children }) => (
    <svg className="tf-icon" width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
        {children}
    </svg>
);

export const PlayIcon = (p: IconProps) => <Svg {...p}><path d="M4.5 3l8 5-8 5z" fill="currentColor" /></Svg>;
export const EditIcon = (p: IconProps) => <Svg {...p}><path d="M2 14l.8-3.2L11 2.6a1.4 1.4 0 012 2l-8.2 8.2z" /><path d="M9.8 3.8l2.4 2.4" /></Svg>;
export const CopyIcon = (p: IconProps) => <Svg {...p}><rect x="5" y="5" width="9" height="9" rx="1.5" /><path d="M11 5V3.5A1.5 1.5 0 009.5 2h-6A1.5 1.5 0 002 3.5v6A1.5 1.5 0 003.5 11H5" /></Svg>;
export const DuplicateIcon = (p: IconProps) => <Svg {...p}><rect x="5" y="5" width="9" height="9" rx="1.5" /><path d="M9.5 7.5v4M7.5 9.5h4" /></Svg>;
export const TrashIcon = (p: IconProps) => <Svg {...p}><path d="M2.5 4h11M6 4V2.5h4V4M4 4l.7 9.5h6.6L12 4M6.8 7v4M9.2 7v4" /></Svg>;
export const TransferIcon = (p: IconProps) => <Svg {...p}><path d="M2 5h11M10.5 2.5L13 5l-2.5 2.5M14 11H3M5.5 8.5L3 11l2.5 2.5" /></Svg>;
export const ExportIcon = (p: IconProps) => <Svg {...p}><path d="M8 10V2M5 5l3-3 3 3M2.5 10v3.5h11V10" /></Svg>;
export const UpIcon = (p: IconProps) => <Svg {...p}><path d="M4 10l4-4 4 4" /></Svg>;
export const DownIcon = (p: IconProps) => <Svg {...p}><path d="M4 6l4 4 4-4" /></Svg>;
export const CloseIcon = (p: IconProps) => <Svg {...p}><path d="M4 4l8 8M12 4l-8 8" /></Svg>;
export const CheckIcon = (p: IconProps) => <Svg {...p}><path d="M3 8.5l3.2 3.2L13 5" /></Svg>;
export const PlusIcon = (p: IconProps) => <Svg {...p}><path d="M8 3v10M3 8h10" /></Svg>;
export const RunFromHereIcon = (p: IconProps) => <Svg {...p}><path d="M8 2v8M4.5 7L8 10.5 11.5 7M3 13.5h10" /></Svg>;
export const LockIcon = (p: IconProps) => <Svg {...p}><rect x="3" y="7" width="10" height="7" rx="1.5" /><path d="M5.5 7V5a2.5 2.5 0 015 0v2" /></Svg>;
export const UnlockIcon = (p: IconProps) => <Svg {...p}><rect x="3" y="7" width="10" height="7" rx="1.5" /><path d="M5.5 7V5a2.5 2.5 0 014.8-1" /></Svg>;

export const MoreIcon = (p: IconProps) => <Svg {...p}><circle cx="3.5" cy="8" r="1" fill="currentColor" /><circle cx="8" cy="8" r="1" fill="currentColor" /><circle cx="12.5" cy="8" r="1" fill="currentColor" /></Svg>;
