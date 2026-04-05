"""Segment tree implementations for range sum queries and range-add updates."""

from __future__ import annotations

from typing import Iterable, List


class SegmentTreeLazyPropagation:
    """Range-sum segment tree with lazy propagation.

    The structure supports range addition updates and range sum queries in
    logarithmic time. It is appropriate for large mutable arrays that need many
    overlapping updates and reads.
    """

    def __init__(self, values: Iterable[int]):
        """Build the segment tree from the provided values.

        Time Complexity: O(n), where n is the number of input values.
        Space Complexity: O(n) for the backing tree and lazy arrays.

        Edge cases:
        - Raises ValueError when `values` is None or empty.
        - Works with negative numbers and Python's unbounded integers.
        """

        if values is None:
            raise ValueError("values cannot be None")

        self._values = list(values)
        if not self._values:
            raise ValueError("values cannot be empty")

        self._size = len(self._values)
        self._tree = [0] * (4 * self._size)
        self._lazy = [0] * (4 * self._size)
        self._build(1, 0, self._size - 1)

    def range_add(self, left: int, right: int, delta: int) -> None:
        """Add `delta` to each value in the inclusive range [left, right].

        Time Complexity: O(log n) amortized.
        Space Complexity: O(log n) recursion stack.

        Edge cases:
        - Raises IndexError when the range is outside the array bounds.
        - Raises ValueError when left > right.
        - Accepts very large positive or negative deltas.
        """

        self._validate_range(left, right)
        self._range_add(1, 0, self._size - 1, left, right, delta)

    def range_sum(self, left: int, right: int) -> int:
        """Return the sum of values in the inclusive range [left, right].

        Time Complexity: O(log n) amortized.
        Space Complexity: O(log n) recursion stack.

        Edge cases:
        - Raises IndexError when the range is outside the array bounds.
        - Raises ValueError when left > right.
        - Safely handles very large integer totals because Python integers do
          not overflow.
        """

        self._validate_range(left, right)
        return self._range_sum(1, 0, self._size - 1, left, right)

    def to_list(self) -> List[int]:
        """Materialize the logical array represented by the tree.

        Time Complexity: O(n log n) because each point query is O(log n).
        Space Complexity: O(n) for the returned list.

        Edge cases:
        - Always returns a new list.
        """

        return [self.range_sum(index, index) for index in range(self._size)]

    def _build(self, node: int, left: int, right: int) -> None:
        if left == right:
            self._tree[node] = self._values[left]
            return

        mid = (left + right) // 2
        self._build(node * 2, left, mid)
        self._build(node * 2 + 1, mid + 1, right)
        self._tree[node] = self._tree[node * 2] + self._tree[node * 2 + 1]

    def _push(self, node: int, left: int, right: int) -> None:
        pending = self._lazy[node]
        if pending == 0:
            return

        self._tree[node] += (right - left + 1) * pending
        if left != right:
            self._lazy[node * 2] += pending
            self._lazy[node * 2 + 1] += pending
        self._lazy[node] = 0

    def _range_add(
        self,
        node: int,
        left: int,
        right: int,
        query_left: int,
        query_right: int,
        delta: int,
    ) -> None:
        self._push(node, left, right)
        if query_right < left or right < query_left:
            return

        if query_left <= left and right <= query_right:
            self._lazy[node] += delta
            self._push(node, left, right)
            return

        mid = (left + right) // 2
        self._range_add(node * 2, left, mid, query_left, query_right, delta)
        self._range_add(node * 2 + 1, mid + 1, right, query_left, query_right, delta)
        self._tree[node] = self._tree[node * 2] + self._tree[node * 2 + 1]

    def _range_sum(
        self,
        node: int,
        left: int,
        right: int,
        query_left: int,
        query_right: int,
    ) -> int:
        self._push(node, left, right)
        if query_right < left or right < query_left:
            return 0

        if query_left <= left and right <= query_right:
            return self._tree[node]

        mid = (left + right) // 2
        return self._range_sum(node * 2, left, mid, query_left, query_right) + self._range_sum(
            node * 2 + 1, mid + 1, right, query_left, query_right
        )

    def _validate_range(self, left: int, right: int) -> None:
        if left > right:
            raise ValueError("left cannot be greater than right")
        if left < 0 or right >= self._size:
            raise IndexError("range is out of bounds")


class NaiveRangeArray:
    """Reference implementation for range updates and range queries."""

    def __init__(self, values: Iterable[int]):
        """Store the input values in a mutable Python list.

        Time Complexity: O(n).
        Space Complexity: O(n).

        Edge cases:
        - Raises ValueError when `values` is None or empty.
        """

        if values is None:
            raise ValueError("values cannot be None")

        self._values = list(values)
        if not self._values:
            raise ValueError("values cannot be empty")

    def range_add(self, left: int, right: int, delta: int) -> None:
        """Apply a range update by touching every element explicitly.

        Time Complexity: O(n) in the size of the updated range.
        Space Complexity: O(1).
        """

        self._validate_range(left, right)
        for index in range(left, right + 1):
            self._values[index] += delta

    def range_sum(self, left: int, right: int) -> int:
        """Return a range sum by iterating through the requested slice.

        Time Complexity: O(n) in the size of the queried range.
        Space Complexity: O(1).
        """

        self._validate_range(left, right)
        return sum(self._values[left : right + 1])

    def to_list(self) -> List[int]:
        """Return a copy of the current values.

        Time Complexity: O(n).
        Space Complexity: O(n).
        """

        return list(self._values)

    def _validate_range(self, left: int, right: int) -> None:
        if left > right:
            raise ValueError("left cannot be greater than right")
        if left < 0 or right >= len(self._values):
            raise IndexError("range is out of bounds")
