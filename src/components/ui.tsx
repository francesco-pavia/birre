import Link from "next/link";
import type { ReactNode } from "react";

export function PageHeading({eyebrow,title,action}:{eyebrow?:string;title:string;action?:ReactNode}) {
  return <header className="page-heading"><div>{eyebrow?<span className="eyebrow">{eyebrow}</span>:null}<h1>{title}</h1></div>{action}</header>;
}

export function SectionHeading({eyebrow,title,link,linkLabel}:{eyebrow?:string;title:string;link?:string;linkLabel?:string}) {
  return <div className="section-heading"><div>{eyebrow?<span className="eyebrow">{eyebrow}</span>:null}<h2>{title}</h2></div>{link&&linkLabel&&<Link className="text-link" href={link}>{linkLabel} ↗</Link>}</div>;
}

export function Field({label,children}:{label:string;children:ReactNode}) {
  return <label className="field"><span>{label}</span>{children}</label>;
}
