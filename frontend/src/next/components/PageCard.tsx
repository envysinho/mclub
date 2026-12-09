import type { ReactNode } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/next/components/ui/card";
import { cn } from "@/lib/utils";

type PageCardProps = {
  title?: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  action?: ReactNode;
  className?: string;
};

function PageCard({ title, description, children, action, className }: PageCardProps) {
  const hasHeaderText = Boolean(title || description);
  const hasHeader = hasHeaderText || action;

  return (
    <Card className={cn("[--card-spacing:--spacing(4)] sm:[--card-spacing:--spacing(6)]", className)}>
      {hasHeader && (
        <CardHeader
          className={cn(
            "gap-4 space-y-0",
            action && "flex flex-col sm:flex-row sm:items-start sm:justify-between",
            action && !hasHeaderText && "items-end"
          )}
        >
          {hasHeaderText && (
            <div className="min-w-0 space-y-1">
              {title && <CardTitle className="text-lg font-semibold tracking-tight sm:text-xl">{title}</CardTitle>}
              {description && <CardDescription>{description}</CardDescription>}
            </div>
          )}
          {action && <div className="w-full shrink-0 sm:w-auto">{action}</div>}
        </CardHeader>
      )}
      <CardContent>{children}</CardContent>
    </Card>
  );
}

export default PageCard;
