"use client";

import {
  CircleCheckIcon,
  DatabaseIcon,
  FolderIcon,
  GaugeIcon,
  HardDriveIcon,
  LayoutDashboardIcon,
  PieChartIcon,
  Trash2Icon,
  TriangleAlertIcon,
  UploadCloudIcon,
  UsersIcon,
  type LucideIcon,
} from "lucide-react";
import { Bar, BarChart, Label, Pie, PieChart, XAxis, YAxis } from "recharts";
import { cn } from "cn";

import { formatBytes } from "@/lib/files/record";
import type { ServerStorageOverview } from "@/lib/queries/storage";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { UserManagement } from "./user-management";

type StatCardProps = {
  label: string;
  value: string;
  hint: string;
  icon: LucideIcon;
  className?: string;
};

function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  className,
}: StatCardProps) {
  return (
    <Card size="sm" className={cn("h-full", className)}>
      <CardContent className="flex items-start gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <Icon className="size-4" />
        </span>
        <div className="min-w-0">
          <p className="text-xs text-muted-foreground">{label}</p>
          <p className="truncate font-medium tabular-nums">{value}</p>
          <p className="truncate text-xs text-muted-foreground">{hint}</p>
        </div>
      </CardContent>
    </Card>
  );
}

const donutConfig = {
  used: {
    label: "Used",
    color: "var(--chart-1)",
  },
  free: {
    label: "Free space",
    color: "var(--muted)",
  },
} satisfies ChartConfig;

const compositionConfig = {
  active: {
    label: "Stored files",
    color: "var(--chart-1)",
  },
  trash: {
    label: "Trash",
    color: "var(--destructive)",
  },
  reserved: {
    label: "Upload reservations",
    color: "var(--chart-3)",
  },
  free: {
    label: "Free / headroom",
    color: "var(--muted-foreground)",
  },
} satisfies ChartConfig;

function chartValue(value: unknown, name: unknown) {
  return (
    <div className="flex w-full items-center justify-between gap-6">
      <span className="text-muted-foreground">{String(name)}</span>
      <span className="font-medium tabular-nums">
        {formatBytes(Number(value))}
      </span>
    </div>
  );
}

const STAT_SPANS = [
  "lg:col-span-4",
  "lg:col-span-4",
  "lg:col-span-4",
  "lg:col-span-3",
  "lg:col-span-3",
  "lg:col-span-3",
  "md:col-span-2 lg:col-span-3",
];

export function DashboardSkeleton() {
  return (
    <>
      <Skeleton className="h-11 w-48 rounded-xl" />
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-12">
        <Skeleton className="h-44 rounded-xl md:col-span-2 lg:col-span-7" />
        <Skeleton className="h-44 rounded-xl md:col-span-2 lg:col-span-5" />
        {STAT_SPANS.map((span, index) => (
          <Skeleton key={index} className={`h-20 rounded-xl ${span}`} />
        ))}
      </div>
    </>
  );
}

const WARNING_PERCENT = 75;
const CRITICAL_PERCENT = 90;

type StorageStatus = {
  label: string;
  detail: string;
  variant: "secondary" | "outline" | "destructive";
  className?: string;
  icon: LucideIcon;
};

function getStorageStatus(limited: boolean, percent: number): StorageStatus {
  if (!limited) {
    return {
      label: "No limit",
      detail: "No capacity cap is set. Uploads are never blocked by storage.",
      variant: "secondary",
      icon: GaugeIcon,
    };
  }

  if (percent >= 100) {
    return {
      label: "Full",
      detail: "Capacity is used up. New uploads are blocked.",
      variant: "destructive",
      icon: TriangleAlertIcon,
    };
  }

  if (percent >= CRITICAL_PERCENT) {
    return {
      label: "Almost full",
      detail: `Critical: ${CRITICAL_PERCENT}% or more of capacity is used. Uploads stop at 100%.`,
      variant: "destructive",
      icon: TriangleAlertIcon,
    };
  }

  if (percent >= WARNING_PERCENT) {
    return {
      label: "Filling up",
      detail: `Warning: ${WARNING_PERCENT}% or more of capacity is used. Uploads stop at 100%.`,
      variant: "outline",
      className: "border-chart-3/40 bg-chart-3/10 text-chart-3",
      icon: GaugeIcon,
    };
  }

  return {
    label: "Healthy",
    detail: `Below ${WARNING_PERCENT}% of capacity is used.`,
    variant: "secondary",
    icon: CircleCheckIcon,
  };
}

export function DashboardView({ storage }: { storage: ServerStorageOverview }) {
  const limited = storage.capacityBytes > 0;
  const percent = limited
    ? Math.min(
        100,
        Math.round((storage.usedBytes / storage.capacityBytes) * 100),
      )
    : 0;
  const status = getStorageStatus(limited, percent);
  const StatusIcon = status.icon;
  const freeBytes = limited ? (storage.remainingBytes ?? 0) : 0;
  const activeBytes = Math.max(0, storage.fileBytes - storage.trashBytes);
  const quotaHeadroom = Math.max(
    0,
    storage.totalQuotaBytes - storage.usedBytes,
  );
  const quotaUsed = Math.min(storage.usedBytes, storage.totalQuotaBytes);

  const donutData = limited
    ? [
        {
          label: "Used",
          bytes: storage.usedBytes,
          fill: "var(--color-used)",
        },
        { label: "Free space", bytes: freeBytes, fill: "var(--color-free)" },
      ]
    : [
        {
          label: "Used",
          bytes: storage.usedBytes,
          fill: "var(--color-used)",
        },
      ];

  const compositionData = [
    {
      scope: "Server",
      active: activeBytes,
      trash: storage.trashBytes,
      reserved: storage.reservedBytes,
      free: freeBytes,
    },
    {
      scope: "Quota",
      active: activeBytes,
      trash: storage.trashBytes,
      reserved: storage.reservedBytes,
      free: quotaHeadroom,
    },
  ];

  return (
    <>
      <header className="flex items-center gap-3">
        <span className="flex size-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <LayoutDashboardIcon className="size-5" />
        </span>
        <div className="flex flex-col gap-0.5">
          <h1 className="font-heading text-2xl leading-snug font-semibold">
            Dashboard
          </h1>
          <p className="text-sm text-muted-foreground">
            Storage, users, and server capacity at a glance.
          </p>
        </div>
        <Tooltip>
          <TooltipTrigger
            render={
              <Badge
                variant={status.variant}
                className={cn("ml-auto gap-1.5", status.className)}
              />
            }
          >
            <StatusIcon />
            {status.label}
            {limited ? (
              <span className="font-normal opacity-80">{percent}%</span>
            ) : null}
          </TooltipTrigger>
          <TooltipContent>{status.detail}</TooltipContent>
        </Tooltip>
      </header>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-12">
        <Card className="md:col-span-2 lg:col-span-7">
          <CardHeader>
            <CardTitle>Server storage</CardTitle>
            <CardDescription>
              {limited
                ? `${formatBytes(freeBytes)} left before uploads stop.`
                : "No server cap. Set one in Settings under Storage settings."}
            </CardDescription>
            <CardAction>
              <Badge variant="outline">
                <HardDriveIcon />
                {limited ? formatBytes(storage.capacityBytes) : "Unlimited"}
              </Badge>
            </CardAction>
          </CardHeader>
          <CardContent>
            <div className="grid items-center gap-4 sm:grid-cols-[minmax(0,12rem)_1fr]">
              <ChartContainer
                config={donutConfig}
                className="mx-auto aspect-square size-48"
              >
                <PieChart>
                  <ChartTooltip
                    cursor={false}
                    content={
                      <ChartTooltipContent hideLabel formatter={chartValue} />
                    }
                  />
                  {!limited ? (
                    <Pie
                      data={[{ bytes: 1 }]}
                      dataKey="bytes"
                      innerRadius={58}
                      outerRadius={78}
                      fill="var(--color-free)"
                      strokeWidth={0}
                      isAnimationActive={false}
                      tooltipType="none"
                    />
                  ) : null}
                  <Pie
                    data={donutData}
                    dataKey="bytes"
                    nameKey="label"
                    innerRadius={58}
                    outerRadius={78}
                    strokeWidth={4}
                    paddingAngle={limited ? 2 : 0}
                  >
                    <Label
                      content={({ viewBox }) => {
                        if (viewBox && "cx" in viewBox && "cy" in viewBox) {
                          return (
                            <text
                              x={viewBox.cx}
                              y={viewBox.cy}
                              textAnchor="middle"
                              dominantBaseline="middle"
                            >
                              <tspan
                                x={viewBox.cx}
                                y={viewBox.cy}
                                className="fill-foreground text-2xl font-semibold"
                              >
                                {limited ? `${percent}%` : "No limit"}
                              </tspan>
                              <tspan
                                x={viewBox.cx}
                                y={(viewBox.cy || 0) + 22}
                                className="fill-muted-foreground text-xs"
                              >
                                used
                              </tspan>
                            </text>
                          );
                        }
                      }}
                    />
                  </Pie>
                </PieChart>
              </ChartContainer>

              <div className="flex flex-col gap-3">
                <div className="flex flex-col gap-1">
                  <div className="flex items-baseline gap-1">
                    <span className="font-heading text-3xl font-semibold tabular-nums">
                      {formatBytes(storage.usedBytes)}
                    </span>
                    <span className="text-sm text-muted-foreground">
                      used of{" "}
                      {limited
                        ? formatBytes(storage.capacityBytes)
                        : "unlimited"}
                    </span>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    {limited
                      ? `${formatBytes(freeBytes)} remaining`
                      : "No capacity cap is configured"}
                  </p>
                </div>

                <dl className="grid grid-cols-2 gap-2 text-sm">
                  <div className="rounded-lg border p-2.5">
                    <dt className="text-xs text-muted-foreground">
                      Stored files
                    </dt>
                    <dd className="font-medium tabular-nums">
                      {formatBytes(activeBytes)}
                    </dd>
                  </div>
                  <div className="rounded-lg border p-2.5">
                    <dt className="text-xs text-muted-foreground">Trash</dt>
                    <dd className="font-medium tabular-nums">
                      {formatBytes(storage.trashBytes)}
                    </dd>
                  </div>
                  <div className="rounded-lg border p-2.5">
                    <dt className="text-xs text-muted-foreground">
                      Upload reservations
                    </dt>
                    <dd className="font-medium tabular-nums">
                      {formatBytes(storage.reservedBytes)}
                    </dd>
                  </div>
                  <div className="rounded-lg border p-2.5">
                    <dt className="text-xs text-muted-foreground">
                      Free space
                    </dt>
                    <dd className="font-medium tabular-nums">
                      {limited ? formatBytes(freeBytes) : "No limit"}
                    </dd>
                  </div>
                </dl>

                {storage.serverFull ? (
                  <Alert variant="destructive">
                    <TriangleAlertIcon />
                    <AlertTitle>Server storage full</AlertTitle>
                    <AlertDescription>
                      New uploads are blocked.
                    </AlertDescription>
                  </Alert>
                ) : null}
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="md:col-span-2 lg:col-span-5">
          <CardHeader>
            <CardTitle>Storage allocation</CardTitle>
            <CardDescription>
              Server space against the quota allocated to users.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <ChartContainer
              config={compositionConfig}
              className="aspect-auto h-40 w-full"
            >
              <BarChart
                accessibilityLayer
                data={compositionData}
                layout="vertical"
                margin={{ left: 0, right: 8 }}
              >
                <XAxis type="number" hide />
                <YAxis
                  type="category"
                  dataKey="scope"
                  tickLine={false}
                  axisLine={false}
                  width={48}
                />
                <ChartTooltip
                  cursor={false}
                  content={
                    <ChartTooltipContent hideLabel formatter={chartValue} />
                  }
                />
                <ChartLegend
                  content={<ChartLegendContent className="flex-wrap gap-x-4" />}
                />
                <Bar
                  dataKey="active"
                  stackId="storage"
                  fill="var(--color-active)"
                  radius={[4, 0, 0, 4]}
                />
                <Bar
                  dataKey="trash"
                  stackId="storage"
                  fill="var(--color-trash)"
                />
                <Bar
                  dataKey="reserved"
                  stackId="storage"
                  fill="var(--color-reserved)"
                />
                <Bar
                  dataKey="free"
                  stackId="storage"
                  fill="var(--color-free)"
                  radius={[0, 4, 4, 0]}
                />
              </BarChart>
            </ChartContainer>

            <div className="flex flex-col gap-2 border-t pt-3 text-sm">
              <div className="flex items-center justify-between gap-3">
                <span className="text-muted-foreground">Quota used</span>
                <span className="font-medium tabular-nums">
                  {formatBytes(quotaUsed)} of{" "}
                  {formatBytes(storage.totalQuotaBytes)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-muted-foreground">Quota headroom</span>
                <span className="font-medium tabular-nums">
                  {formatBytes(quotaHeadroom)}
                </span>
              </div>
            </div>
          </CardContent>
        </Card>

        <StatCard
          className="lg:col-span-4"
          label="Stored files"
          value={formatBytes(storage.fileBytes)}
          hint={`${storage.fileCount} file${storage.fileCount === 1 ? "" : "s"}`}
          icon={FolderIcon}
        />
        <StatCard
          className="lg:col-span-4"
          label="Trash"
          value={formatBytes(storage.trashBytes)}
          hint={`${storage.trashCount} item${storage.trashCount === 1 ? "" : "s"}`}
          icon={Trash2Icon}
        />
        <StatCard
          className="lg:col-span-4"
          label="Upload reservations"
          value={formatBytes(storage.reservedBytes)}
          hint={`${storage.reservationCount} in flight`}
          icon={UploadCloudIcon}
        />
        <StatCard
          className="lg:col-span-3"
          label="Storage capacity"
          value={limited ? formatBytes(storage.capacityBytes) : "Unlimited"}
          hint={
            limited
              ? `${formatBytes(freeBytes)} remaining`
              : "Set in Storage settings"
          }
          icon={HardDriveIcon}
        />
        <StatCard
          className="lg:col-span-3"
          label="Users"
          value={String(storage.userCount)}
          hint={`${formatBytes(storage.totalQuotaBytes)} total quota`}
          icon={UsersIcon}
        />
        <StatCard
          className="lg:col-span-3"
          label="Quota headroom"
          value={formatBytes(quotaHeadroom)}
          hint={`${formatBytes(quotaUsed)} of quota used`}
          icon={PieChartIcon}
        />
        <StatCard
          className="md:col-span-2 lg:col-span-3"
          label="Max upload size"
          value={formatBytes(storage.maxUploadSizeBytes)}
          hint="Per file, set in Storage settings"
          icon={DatabaseIcon}
        />
      </div>

      <UserManagement />
    </>
  );
}
