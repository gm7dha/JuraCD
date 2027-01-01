import type { ReactNode } from "react";

const icon = (children: ReactNode) =>
  function Icon({ size = 24 }: { size?: number }) {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {children}
      </svg>
    );
  };

export const Icons = {
  Library: icon(<><rect x="4" y="4" width="7" height="7" rx="1" /><rect x="13" y="4" width="7" height="7" rx="1" /><rect x="4" y="13" width="7" height="7" rx="1" /><rect x="13" y="13" width="7" height="7" rx="1" /></>),
  Spines: icon(<path d="M4 4.5h4v15H4zM8 4.5h4v15H8zM13.6 5.6l3.8-1 3.7 14.3-3.8 1z" />),
  Flick: icon(<><rect x="7" y="5.5" width="10" height="13" rx="1" /><path d="M4.5 8v8M2 9.5v5M19.5 8v8M22 9.5v5" /></>),
  List: icon(<path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01" />),
  Artists: icon(<><circle cx="12" cy="8" r="4" /><path d="M4.5 20.5a7.5 7.5 0 0 1 15 0" /></>),
  Camera: icon(<><path d="M4 8h3l1.6-2.5h6.8L17 8h3a1 1 0 0 1 1 1v9.5a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z" /><circle cx="12" cy="13.3" r="3.6" /></>),
  Barcode: icon(<path d="M4 6v12M7.5 6v12M10 6v12M14 6v12M17 6v12M20 6v12" />),
  Bell: icon(<><path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15z" /><path d="M10 20.5a2.2 2.2 0 0 0 4 0" /></>),
  Fork: icon(<path d="M12 3v18M5.5 4v4.5a4 4 0 0 0 4 4h5a4 4 0 0 0 4-4V4" />),
  Settings: icon(<><path d="M4 7h9M17 7h3M4 17h3M11 17h9" /><circle cx="15" cy="7" r="2" /><circle cx="9" cy="17" r="2" /></>),
  Search: icon(<><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4.5 4.5" /></>),
  Back: icon(<path d="m14.5 5-7 7 7 7" />),
  Next: icon(<path d="m9.5 5 7 7-7 7" />),
  Cross: icon(<path d="M6 6l12 12M18 6 6 18" />),
  Star: icon(<path d="M11 3.5l1.9 5.1 5.1 1.9-5.1 1.9L11 17.5l-1.9-5.1L4 10.5l5.1-1.9zM18.5 15.5l.9 2.1 2.1.9-2.1.9-.9 2.1-.9-2.1-2.1-.9 2.1-.9z" />),
  Tree: icon(<><circle cx="12" cy="5.5" r="2.5" /><circle cx="5.5" cy="18" r="2.5" /><circle cx="18.5" cy="18" r="2.5" /><path d="M12 8v4M5.5 15.5V12h13v3.5" /></>),
  Pencil: icon(<path d="M4.5 19.5l1-4.2L16.6 4.2a1.6 1.6 0 0 1 2.3 0l.9.9a1.6 1.6 0 0 1 0 2.3L8.7 18.5zM14.6 6.2l3.2 3.2" />),
  Tick: icon(<path d="m5 12.5 4.5 4.5L19 7.5" />),
  Heart: icon(<path d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.2 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10z" />),
  Shuffle: icon(<path d="M4 7h3.5c4.5 0 4.5 10 9 10H20M4 17h3.5c1.6 0 2.6-1.2 3.4-2.8M13.2 9.6C14 8.1 15 7 16.5 7H20M17.5 4.5 20 7l-2.5 2.5M17.5 14.5 20 17l-2.5 2.5" />),
  Devices: icon(<><path d="M12 17H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v2M8 20h4" /><rect x="15" y="11" width="6" height="10" rx="1.2" /></>),
  Parcel: icon(<><path d="M3.5 7.5 12 3l8.5 4.5v9L12 21l-8.5-4.5z" /><path d="M3.5 7.5 12 12l8.5-4.5M12 12v9M7.75 5.25l8.5 4.5" /></>),
  Look: icon(<><circle cx="12" cy="12" r="8.5" /><path d="M12 3.5v17a8.5 8.5 0 0 0 0-17z" fill="currentColor" /></>),
  Sheet: icon(<><path d="M6 3.5h8.5L19 8v12.5H6z" /><path d="M14 3.5V8.5h5M9 12.5h7M9 16h7" /></>),
  Save: icon(<path d="M12 4v11M7.5 10.5 12 15l4.5-4.5M4.5 19.5h15" />),
  Disc: icon(<><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="2.6" /></>),
};
