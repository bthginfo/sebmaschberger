// The icons a content item can name (ContentItem.icon). No "use client": the published page reads the drawing of the
// icons a page uses from here on the server (src/lib/page-icons.ts), the CMS takes the whole set (./content-icon-full.tsx).
import {
  Accessibility, ArrowDown, ArrowRight, ArrowUpRight, Award, Baby, BadgeCheck, Bike, BookMarked, BookOpen,
  BriefcaseBusiness, Building2, CalendarCheck2, CalendarDays, Camera, Car, Check, ChevronDown, CircleAlert, CircleCheck,
  Euro, CircleHelp, Clock3, Columns3, Compass, CreditCard, Download, ExternalLink, Eye, Factory,
  FileCheck2, Files, FileText, Fingerprint, Flag, FolderOpen, Gavel, Globe, GraduationCap, Hammer,
  HandHeart, Handshake, HardHat, HeartHandshake, HeartPulse, Hourglass, House, Image, Images, Info,
  KeyRound, Landmark, Languages, LayoutGrid, Leaf, LifeBuoy, Lightbulb, Link, ListChecks, LockKeyhole,
  Mail, MapPin, MessageSquare, MessagesSquare, Monitor, Network, Phone, Plane, Plus, ReceiptText, Route,
  Scale, Search, Send, Shield, ShieldCheck, Siren, Smartphone, Store, Target, Timer, TrainFront,
  TrendingUp, Truck, Umbrella, Upload, UserRound, UsersRound, Video, Wallet, Wrench,
  type LucideIcon,
} from "lucide-react";

const icons: Record<string, LucideIcon> = { Accessibility, ArrowDown, ArrowRight, ArrowUpRight, Award, Baby, BadgeCheck, Bike, BookMarked, BookOpen, BriefcaseBusiness, Building2, CalendarCheck2, CalendarDays, Camera, Car, Check, CircleAlert, CircleCheck, Euro, CircleHelp, Clock3, Columns3, Compass, CreditCard, Download, ExternalLink, Eye, Factory, FileCheck2, Files, FileText, Fingerprint, Flag, FolderOpen, Gavel, Globe, GraduationCap, Hammer, HandHeart, Handshake, HardHat, HeartHandshake, HeartPulse, Hourglass, House, Image, Images, Info, KeyRound, Landmark, Languages, LayoutGrid, Leaf, LifeBuoy, Lightbulb, Link, ListChecks, LockKeyhole, Mail, MapPin, MessageSquare, MessagesSquare, Monitor, Network, Phone, Plane, ReceiptText, Route, Scale, Search, Send, Shield, ShieldCheck, Siren, Smartphone, Store, Target, Timer, TrainFront, TrendingUp, Truck, Umbrella, Upload, UserRound, UsersRound, Video, Wallet, Wrench };
const normalized = Object.fromEntries(Object.entries(icons).map(([key, icon]) => [key.toLowerCase(), icon]));
const aliases: Record<string, LucideIcon> = { arrow: ArrowUpRight, briefcase: BriefcaseBusiness, work: BriefcaseBusiness, building: Building2, business: Building2, home: House, users: UsersRound, family: UsersRound, heart: HeartHandshake, handshake: HeartHandshake, shield: ShieldCheck, calendar: CalendarDays, clock: Clock3, file: FileText, chevrondown: ChevronDown, circleeuro: Euro };

export const contentIconKey = (name?: string) => (name ?? "").toLowerCase().replace(/[-_ ]/g, "");
/** The icon for a stored name; unknown names fall back to the arrow, as on the website since the first version. */
export function contentIcon(name?: string): LucideIcon {
  return icons[name ?? ""] ?? aliases[contentIconKey(name)] ?? normalized[contentIconKey(name)] ?? ArrowUpRight;
}
