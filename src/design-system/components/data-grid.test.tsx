import { describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import "@/lib/i18n";
import { DataGrid, type DataGridColumn } from "./data-grid";

type Row = { name: string; rate: number; status: string };
const rows: Row[] = [
  { name: "W-1", rate: 10, status: "Up" },
  { name: "W-2", rate: 30, status: "Down" },
  { name: "W-3", rate: 20, status: "Up" },
];
const columns: DataGridColumn<Row>[] = [
  { key: "name", header: "Well Name", value: (r) => r.name },
  { key: "rate", header: "Oil Rate", value: (r) => r.rate },
  { key: "status", header: "Status", value: (r) => r.status },
];
const order = () => screen.getAllByRole("row").slice(1).map((r) => r.getAttribute("data-row"));

describe("DataGrid", () => {
  it("applies the initial sort and cycles ascending → descending → none on header clicks", () => {
    const onView = vi.fn();
    render(<DataGrid rows={rows} columns={columns} rowKey={(r) => r.name} sort={{ key: "rate", direction: "desc" }} onViewChange={onView} />);
    expect(order()).toEqual(["W-2", "W-3", "W-1"]);
    expect(onView).toHaveBeenLastCalledWith([rows[1], rows[2], rows[0]]);
    fireEvent.click(screen.getByText("Well Name"));
    expect(order()).toEqual(["W-1", "W-2", "W-3"]);
    fireEvent.click(screen.getByText("Well Name"));
    expect(order()).toEqual(["W-3", "W-2", "W-1"]);
    fireEvent.click(screen.getByText("Well Name"));
    expect(order()).toEqual(["W-1", "W-2", "W-3"]);
  });

  it("filters by distinct values", () => {
    render(<DataGrid rows={rows} columns={columns} rowKey={(r) => r.name} />);
    const statusHeader = screen.getByText("Status").closest("th")!;
    fireEvent.click(within(statusHeader).getByTitle("Show column filter"));
    fireEvent.click(within(statusHeader).getByLabelText("Up"));
    fireEvent.click(within(statusHeader).getByRole("button", { name: "Filter" }));
    expect(order()).toEqual(["W-2"]);
  });

  it("selects like SelectionMode Extended", () => {
    const onSelection = vi.fn();
    render(<DataGrid rows={rows} columns={columns} rowKey={(r) => r.name} selectable onSelectionChange={onSelection} />);
    fireEvent.click(screen.getByText("W-1"));
    fireEvent.click(screen.getByText("W-3"), { shiftKey: true });
    expect(onSelection).toHaveBeenLastCalledWith(rows);
    fireEvent.click(screen.getByText("W-2"), { ctrlKey: true });
    expect(onSelection).toHaveBeenLastCalledWith([rows[0], rows[2]]);
  });
  it("searches the visible columns client-side, after the debounce", () => {
    vi.useFakeTimers();
    try {
      render(<DataGrid rows={rows} columns={columns} rowKey={(r) => r.name} search={{ placeholder: "Find wells" }} />);
      fireEvent.change(screen.getByLabelText("Find wells"), { target: { value: "down" } });
      expect(order()).toEqual(["W-1", "W-2", "W-3"]);
      act(() => vi.advanceTimersByTime(300));
      expect(order()).toEqual(["W-2"]);
    } finally {
      vi.useRealTimers();
    }
  });

  it("reports server-side search text without filtering the rows itself", () => {
    vi.useFakeTimers();
    try {
      const onChange = vi.fn();
      render(<DataGrid rows={rows} columns={columns} rowKey={(r) => r.name} search={{ mode: "server", onChange }} />);
      fireEvent.change(screen.getByLabelText("Search..."), { target: { value: "W-9" } });
      act(() => vi.advanceTimersByTime(300));
      expect(onChange).toHaveBeenCalledWith("W-9");
      expect(order()).toEqual(["W-1", "W-2", "W-3"]);
    } finally {
      vi.useRealTimers();
    }
  });

  it("pages client-side and shows the items count", () => {
    render(<DataGrid rows={rows} columns={columns} rowKey={(r) => r.name} pagination={{ pageSize: 2 }} countSummary testId="g" />);
    expect(order()).toEqual(["W-1", "W-2"]);
    expect(screen.getByTestId("g-count").textContent).toBe("(Items Count: 3, Selected: 0)");
    fireEvent.click(screen.getByLabelText("Next page"));
    expect(order()).toEqual(["W-3"]);
    expect(screen.getByTestId("g-pager").textContent).toContain("3–3 of 3");
  });

  it("asks for server pages and shows the server total", () => {
    const onPageChange = vi.fn();
    render(<DataGrid rows={rows.slice(0, 2)} columns={columns} rowKey={(r) => r.name} pagination={{ mode: "server", pageSize: 2, page: 0, total: 5, onPageChange }} testId="g" />);
    expect(screen.getByTestId("g-pager").textContent).toContain("1–2 of 5");
    expect(screen.getByTestId("g-pager").textContent).toContain("Page 1 of 3");
    fireEvent.click(screen.getByLabelText("Last page"));
    expect(onPageChange).toHaveBeenCalledWith(2, 2);
  });
});
