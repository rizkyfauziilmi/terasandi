"use client";

import * as React from "react";
import {
  ArrowDownIcon,
  ArrowUpDownIcon,
  ArrowUpIcon,
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ChevronsLeftIcon,
  ChevronsRightIcon,
  Columns3Icon,
  SearchIcon,
} from "lucide-react";
import {
  columnFilteringFeature,
  columnVisibilityFeature,
  createFilteredRowModel,
  createPaginatedRowModel,
  createSortedRowModel,
  filterFn_includesString,
  rowPaginationFeature,
  rowSelectionFeature,
  rowSortingFeature,
  sortFn_alphanumeric,
  sortFn_text,
  tableFeatures,
  useTable,
  type Column,
  type ColumnHelper,
  type ReactTable,
  type Row,
  type RowData,
  type TableOptions,
} from "@tanstack/react-table";
import { cn } from "cn";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export type DataTableColumnMeta = {
  cellClassName?: string;
  headerClassName?: string;
  label?: string;
};

export const dataTableFeatures = tableFeatures({
  columnFilteringFeature,
  columnVisibilityFeature,
  rowPaginationFeature,
  rowSelectionFeature,
  rowSortingFeature,
  filteredRowModel: createFilteredRowModel(),
  paginatedRowModel: createPaginatedRowModel(),
  sortedRowModel: createSortedRowModel(),
  filterFns: { includesString: filterFn_includesString },
  sortFns: { alphanumeric: sortFn_alphanumeric, text: sortFn_text },
  columnMeta: {} as DataTableColumnMeta,
});

export type DataTableFeatures = typeof dataTableFeatures;

export function useDataTable<TData extends RowData>(
  options: Omit<TableOptions<DataTableFeatures, TData>, "features">,
) {
  return useTable<DataTableFeatures, TData>({
    ...options,
    features: dataTableFeatures,
  });
}

export type DataTableInstance<TData extends RowData> = ReactTable<
  DataTableFeatures,
  TData
>;

type DataTableColumnHeaderProps<TData extends RowData, TValue> = {
  column: Column<DataTableFeatures, TData, TValue>;
  title: string;
};

export function DataTableColumnHeader<TData extends RowData, TValue>({
  column,
  title,
}: DataTableColumnHeaderProps<TData, TValue>) {
  if (!column.getCanSort()) {
    return <span>{title}</span>;
  }

  const sorted = column.getIsSorted();
  const SortIcon =
    sorted === "asc"
      ? ArrowUpIcon
      : sorted === "desc"
        ? ArrowDownIcon
        : ArrowUpDownIcon;

  return (
    <Button
      variant="ghost"
      size="xs"
      className="-ml-2 h-7 px-2 font-medium text-foreground"
      onClick={() => column.toggleSorting(sorted === "asc")}
    >
      {title}
      <SortIcon data-icon="inline-end" />
    </Button>
  );
}

export function createDataTableSelectColumn<TData extends RowData>(
  columnHelper: ColumnHelper<DataTableFeatures, TData>,
  {
    getRowLabel,
    label = "Select all rows on this page",
  }: {
    getRowLabel: (row: TData) => string;
    label?: string;
  },
) {
  return columnHelper.display({
    id: "select",
    enableSorting: false,
    enableHiding: false,
    header: ({ table }) => {
      const canSelectAny = table
        .getRowModel()
        .rows.some((row) => row.getCanSelect());

      return (
        <Checkbox
          aria-label={label}
          checked={canSelectAny && table.getIsAllPageRowsSelected()}
          indeterminate={
            canSelectAny &&
            table.getIsSomePageRowsSelected() &&
            !table.getIsAllPageRowsSelected()
          }
          disabled={!canSelectAny}
          onCheckedChange={(checked) =>
            table.toggleAllPageRowsSelected(checked === true)
          }
        />
      );
    },
    cell: ({ row }) => (
      <Checkbox
        aria-label={`Select ${getRowLabel(row.original)}`}
        checked={row.getIsSelected()}
        disabled={!row.getCanSelect()}
        onCheckedChange={(checked) => row.toggleSelected(checked === true)}
      />
    ),
    meta: {
      headerClassName: "w-8 pl-4",
      cellClassName: "w-8 pl-4",
    },
  });
}

type DataTableToolbarProps<TData extends RowData> = {
  table: DataTableInstance<TData>;
  searchColumn?: string;
  searchPlaceholder?: string;
  toolbarEnd?: React.ReactNode;
};

export function DataTableToolbar<TData extends RowData>({
  table,
  searchColumn,
  searchPlaceholder = "Search",
  toolbarEnd,
}: DataTableToolbarProps<TData>) {
  const search = searchColumn ? table.getColumn(searchColumn) : undefined;
  const searchValue = (search?.getFilterValue() as string | undefined) ?? "";
  const hideableColumns = table
    .getAllColumns()
    .filter((column) => column.getCanHide());

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 px-2">
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
        {search ? (
          <InputGroup className="w-full max-w-xs">
            <InputGroupAddon>
              <SearchIcon />
            </InputGroupAddon>
            <InputGroupInput
              value={searchValue}
              onChange={(event) => search.setFilterValue(event.target.value)}
              placeholder={searchPlaceholder}
              aria-label={searchPlaceholder}
            />
          </InputGroup>
        ) : null}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {toolbarEnd}
        {hideableColumns.length > 0 ? (
          <DropdownMenu>
            <DropdownMenuTrigger
              render={<Button variant="outline" size="sm" />}
            >
              <Columns3Icon />
              Columns
              <ChevronDownIcon data-icon="inline-end" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-44">
              <DropdownMenuGroup>
                {hideableColumns.map((column) => (
                  <DropdownMenuCheckboxItem
                    key={column.id}
                    checked={column.getIsVisible()}
                    onCheckedChange={(checked) =>
                      column.toggleVisibility(checked === true)
                    }
                  >
                    {column.columnDef.meta?.label ?? column.id}
                  </DropdownMenuCheckboxItem>
                ))}
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        ) : null}
      </div>
    </div>
  );
}

type DataTableEmptyStateProps = {
  icon: React.ReactNode;
  title: string;
  description: string;
  className?: string;
  children?: React.ReactNode;
};

export function DataTableEmptyState({
  icon,
  title,
  description,
  className,
  children,
}: DataTableEmptyStateProps) {
  return (
    <Empty className={cn("border px-4 py-12", className)}>
      <EmptyHeader>
        <EmptyMedia variant="icon">{icon}</EmptyMedia>
        <EmptyTitle>{title}</EmptyTitle>
        <EmptyDescription>{description}</EmptyDescription>
      </EmptyHeader>
      {children ? <EmptyContent>{children}</EmptyContent> : null}
    </Empty>
  );
}

type DataTableNoResultsProps = {
  query: string;
  onClear: () => void;
  itemLabel?: string;
};

export function DataTableNoResults({
  query,
  onClear,
  itemLabel = "results",
}: DataTableNoResultsProps) {
  return (
    <DataTableEmptyState
      className="border-t"
      icon={<SearchIcon />}
      title={`No ${itemLabel} found`}
      description={`No ${itemLabel} match “${query}”. Try another name or clear the search.`}
    >
      <Button variant="outline" size="sm" onClick={onClear}>
        Clear search
      </Button>
    </DataTableEmptyState>
  );
}

const PAGE_SIZES = [10, 20, 50, 100] as const;

type DataTablePaginationProps<TData extends RowData> = {
  table: DataTableInstance<TData>;
  itemLabel?: string;
};

export function DataTablePagination<TData extends RowData>({
  table,
  itemLabel = "row",
}: DataTablePaginationProps<TData>) {
  const { pageIndex, pageSize } = table.state.pagination;
  const pageCount = table.getPageCount();
  const selectedCount = table.getFilteredSelectedRowModel().rows.length;
  const filteredCount = table.getFilteredRowModel().rows.length;
  const pluralLabel = `${itemLabel}s`;

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 px-2">
      <p className="text-sm text-muted-foreground">
        {selectedCount} of {filteredCount}{" "}
        {filteredCount === 1 ? itemLabel : pluralLabel} selected.
      </p>
      <div className="flex flex-wrap items-center gap-4">
        <div className="hidden items-center gap-2 sm:flex">
          <span className="text-sm text-muted-foreground">Rows per page</span>
          <Select
            value={String(pageSize)}
            onValueChange={(value) => {
              if (value) table.setPageSize(Number(value));
            }}
          >
            <SelectTrigger
              size="sm"
              className="w-16"
              aria-label="Rows per page"
            >
              <SelectValue>{(value: string) => value}</SelectValue>
            </SelectTrigger>
            <SelectContent align="end">
              <SelectGroup>
                {PAGE_SIZES.map((size) => (
                  <SelectItem key={size} value={String(size)}>
                    {size}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
        </div>
        <div className="flex items-center gap-1">
          <span className="text-sm text-muted-foreground">
            Page {pageCount === 0 ? 0 : pageIndex + 1} of {pageCount}
          </span>
          <Button
            variant="outline"
            size="icon-sm"
            aria-label="Go to first page"
            disabled={!table.getCanPreviousPage()}
            onClick={() => table.firstPage()}
          >
            <ChevronsLeftIcon />
          </Button>
          <Button
            variant="outline"
            size="icon-sm"
            aria-label="Go to previous page"
            disabled={!table.getCanPreviousPage()}
            onClick={() => table.previousPage()}
          >
            <ChevronLeftIcon />
          </Button>
          <Button
            variant="outline"
            size="icon-sm"
            aria-label="Go to next page"
            disabled={!table.getCanNextPage()}
            onClick={() => table.nextPage()}
          >
            <ChevronRightIcon />
          </Button>
          <Button
            variant="outline"
            size="icon-sm"
            aria-label="Go to last page"
            disabled={!table.getCanLastPage()}
            onClick={() => table.lastPage()}
          >
            <ChevronsRightIcon />
          </Button>
        </div>
      </div>
    </div>
  );
}

export type DataTableRowProps<TData extends RowData> = {
  row: Row<DataTableFeatures, TData>;
  className?: string;
  rowProps: React.ComponentProps<"tr">;
  children: React.ReactNode;
};

type DataTableProps<TData extends RowData> = {
  table: DataTableInstance<TData>;
  rowClassName?: string;
  getRowProps?: (
    row: Row<DataTableFeatures, TData>,
  ) => React.ComponentProps<"tr">;
  renderRow?: (props: DataTableRowProps<TData>) => React.ReactNode;
  emptyRow?: React.ReactNode;
};

export function DataTable<TData extends RowData>({
  table,
  rowClassName,
  getRowProps,
  renderRow,
  emptyRow,
}: DataTableProps<TData>) {
  const rows = table.getRowModel().rows;
  const columnCount = table.getVisibleLeafColumns().length;

  return (
    <Table>
      <TableHeader>
        {table.getHeaderGroups().map((headerGroup) => (
          <TableRow key={headerGroup.id} className="hover:bg-transparent">
            {headerGroup.headers.map((header) => (
              <TableHead
                key={header.id}
                className={cn(header.column.columnDef.meta?.headerClassName)}
              >
                {header.isPlaceholder ? null : (
                  <table.FlexRender header={header} />
                )}
              </TableHead>
            ))}
          </TableRow>
        ))}
      </TableHeader>
      <TableBody>
        {rows.length > 0
          ? rows.map((row) => {
              const { className: rowPropsClassName, ...rowProps } =
                getRowProps?.(row) ?? {};
              const className = cn(rowClassName, rowPropsClassName);
              const cells = row.getVisibleCells().map((cell) => (
                <TableCell
                  key={cell.id}
                  className={cn(cell.column.columnDef.meta?.cellClassName)}
                >
                  <table.FlexRender cell={cell} />
                </TableCell>
              ));

              return (
                <React.Fragment key={row.id}>
                  {renderRow ? (
                    renderRow({
                      row,
                      className,
                      rowProps,
                      children: cells,
                    })
                  ) : (
                    <TableRow
                      {...rowProps}
                      className={className}
                      data-state={row.getIsSelected() ? "selected" : undefined}
                    >
                      {cells}
                    </TableRow>
                  )}
                </React.Fragment>
              );
            })
          : (emptyRow ?? (
              <TableRow className="hover:bg-transparent">
                <TableCell
                  colSpan={columnCount}
                  className="h-24 text-center text-muted-foreground"
                >
                  No results.
                </TableCell>
              </TableRow>
            ))}
      </TableBody>
    </Table>
  );
}
