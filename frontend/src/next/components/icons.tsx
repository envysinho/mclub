/**
 * Icon adapter: exposes Phosphor icons under the names the codebase already
 * uses (originally lucide-react), so pages import from "@/next/components/icons".
 *
 * Phosphor supports weights: "thin" | "light" | "regular" | "bold" | "fill" | "duotone".
 * Default here is "regular"; pass `weight="fill"` (e.g. active nav items) for emphasis.
 */
import { forwardRef, type ComponentType, type ForwardRefExoticComponent, type RefAttributes } from "react";
import * as Ph from "@phosphor-icons/react";
import type { IconProps } from "@phosphor-icons/react";

/** The props every icon of this app takes: the Phosphor ones plus the lucide ones we ignore. */
export type AppIconProps = IconProps & { strokeWidth?: number | string; absoluteStrokeWidth?: boolean };
export type AppIcon = ForwardRefExoticComponent<AppIconProps & RefAttributes<SVGSVGElement>>;

function adapt(PhIcon: ComponentType<IconProps & RefAttributes<SVGSVGElement>>, displayName: string): AppIcon {
  const Icon = forwardRef<SVGSVGElement, AppIconProps>(function Icon(
    // `strokeWidth` and `absoluteStrokeWidth` are lucide-only props; drop them.
    // eslint-disable-next-line no-unused-vars
    { strokeWidth, absoluteStrokeWidth, size = 24, weight = "regular", ...props },
    ref
  ) {
    return <PhIcon ref={ref} size={size} weight={weight} aria-hidden="true" {...props} />;
  });
  Icon.displayName = displayName;
  return Icon;
}

export const ChatDots = adapt(Ph.ChatCircleDots, "ChatDots");
export const Activity = adapt(Ph.Pulse, "Activity");
export const ArrowRight = adapt(Ph.ArrowRight, "ArrowRight");
export const Banknote = adapt(Ph.Money, "Banknote");
export const BarChart3 = adapt(Ph.ChartBar, "BarChart3");
export const AlertTriangle = adapt(Ph.Warning, "AlertTriangle");
export const Boxes = adapt(Ph.Stack, "Boxes");
export const Calculator = adapt(Ph.Calculator, "Calculator");
export const CalendarCheck = adapt(Ph.CalendarCheck, "CalendarCheck");
export const Camera = adapt(Ph.Camera, "Camera");
export const CheckCircle2 = adapt(Ph.CheckCircle, "CheckCircle2");
export const CheckIcon = adapt(Ph.Check, "CheckIcon");
export const ChevronDown = adapt(Ph.CaretDown, "ChevronDown");
export const ChevronDownIcon = ChevronDown;
export const ChevronsUpDown = adapt(Ph.CaretUpDown, "ChevronsUpDown");
export const ChevronLeft = adapt(Ph.CaretLeft, "ChevronLeft");
export const ChevronRight = adapt(Ph.CaretRight, "ChevronRight");
export const ChevronRightIcon = ChevronRight;
export const ClipboardCopy = adapt(Ph.ClipboardText, "ClipboardCopy");
export const Copy = adapt(Ph.Copy, "Copy");
export const CreditCard = adapt(Ph.CreditCard, "CreditCard");
export const Download = adapt(Ph.DownloadSimple, "Download");
export const KeyRound = adapt(Ph.Key, "KeyRound");
export const LayoutDashboard = adapt(Ph.SquaresFour, "LayoutDashboard");
export const Home = adapt(Ph.House, "Home");
export const Receipt = adapt(Ph.Receipt, "Receipt");
export const Hourglass = adapt(Ph.HourglassMedium, "Hourglass");
export const LayoutGrid = adapt(Ph.SquaresFour, "LayoutGrid");
export const List = adapt(Ph.List, "List");
export const LogIn = adapt(Ph.SignIn, "LogIn");
export const LogOut = adapt(Ph.SignOut, "LogOut");
export const Moon = adapt(Ph.Moon, "Moon");
export const MoreHorizontal = adapt(Ph.DotsThree, "MoreHorizontal");
export const Package = adapt(Ph.Package, "Package");
export const PackageCheck = adapt(Ph.Package, "PackageCheck");
export const PackagePlus = adapt(Ph.Plus, "PackagePlus");
export const PanelLeftClose = adapt(Ph.SidebarSimple, "PanelLeftClose");
export const PanelLeftIcon = adapt(Ph.SidebarSimple, "PanelLeftIcon");
export const PanelLeftOpen = adapt(Ph.SidebarSimple, "PanelLeftOpen");
export const Pencil = adapt(Ph.PencilSimple, "Pencil");
export const QrCode = adapt(Ph.QrCode, "QrCode");
export const Repeat2 = adapt(Ph.Repeat, "Repeat2");
export const Save = adapt(Ph.FloppyDisk, "Save");
export const Scale = adapt(Ph.Scales, "Scale");
export const ScanLine = adapt(Ph.Scan, "ScanLine");
export const Search = adapt(Ph.MagnifyingGlass, "Search");
export const SendHorizontal = adapt(Ph.PaperPlaneRight, "SendHorizontal");
export const ShieldCheck = adapt(Ph.ShieldCheck, "ShieldCheck");
export const ShieldX = adapt(Ph.ShieldSlash, "ShieldX");
export const ShoppingCart = adapt(Ph.ShoppingCartSimple, "ShoppingCart");
export const Smartphone = adapt(Ph.DeviceMobile, "Smartphone");
export const Sparkles = adapt(Ph.Sparkle, "Sparkles");
export const Sun = adapt(Ph.Sun, "Sun");
export const Trash2 = adapt(Ph.Trash, "Trash2");
export const TrendingDown = adapt(Ph.TrendDown, "TrendingDown");
export const TrendingUp = adapt(Ph.TrendUp, "TrendingUp");
export const UserPlus = adapt(Ph.UserPlus, "UserPlus");
export const Users = adapt(Ph.Users, "Users");
export const Wallet = adapt(Ph.Wallet, "Wallet");
export const WalletCards = adapt(Ph.Wallet, "WalletCards");
export const X = adapt(Ph.X, "X");
export const XIcon = X;
export const CalendarDays = adapt(Ph.CalendarBlank, "CalendarDays");
export const Loader2 = adapt(Ph.CircleNotch, "Loader2");
export const LoaderCircle = Loader2;
export const MessageCircle = adapt(Ph.WhatsappLogo, "MessageCircle");
export const Plus = adapt(Ph.Plus, "Plus");
export const RefreshCw = adapt(Ph.ArrowsClockwise, "RefreshCw");
export const RefreshCcw = adapt(Ph.ArrowCounterClockwise, "RefreshCcw");
export const RotateCcw = adapt(Ph.ArrowCounterClockwise, "RotateCcw");
export const SlidersHorizontal = adapt(Ph.SlidersHorizontal, "SlidersHorizontal");

// Sidebar
export const Barbell = adapt(Ph.Barbell, "Barbell");
export const UserCircle = adapt(Ph.UserCircle, "UserCircle");
