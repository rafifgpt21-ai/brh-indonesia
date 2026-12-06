import "./redaksi.css";

export default function RedaksiLayout({ children }: LayoutProps<"/redaksi">) {
  return <div className="rdx-root">{children}</div>;
}
