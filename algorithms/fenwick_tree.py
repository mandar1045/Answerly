"""Fenwick tree implementations for prefix and range sum queries."""

from __future__ import annotations

from typing import Iterable, List


class FenwickTree:
    """Binary Indexed Tree for point updates and prefix/range sums."""

    def __init__(self, values: Iterable[int]):
        """Build a Fenwick tree from the given values.

        Time Complexity: O(n log n).
        Space Complexity: O(n).

        Edge cases:
        - Raises ValueError when `values` is None or empty.
        - Supports negative values and arbitrarily large Python integers.
        """

        if values is None:
            raise ValueError("values cannot be None")

        self._values = list(values)
        if not self._values:
            raise ValueError("values cannot be empty")

        self._size = len(self._values)
        self._tree = [0] * (self._size + 1)
        for index, value in enumerate(self._values):
            self.add(index, value)

    def add(self, index: int, delta: int) -> None:
        """Add `delta` to the element at `index`.

        Time Complexity: O(log n).
        Space Complexity: O(1).

        Edge cases:
        - Raises IndexError when index is outside the valid range.
        """

        self._validate_index(index)
        internal = index + 1
        while internal <= self._size:
            self._tree[internal] += delta
            internal += internal & -internal

    def prefix_sum(self, index: int) -> int:
        """Return the inclusive prefix sum from 0 through `index`.

        Time Complexity: O(log n).
        Space Complexity: O(1).

        Edge cases:
        - Raises IndexError when index is outside the valid range.
        """

        self._validate_index(index)
        total = 0
        internal = index + 1
        while internal > 0:
            total += self._tree[internal]
            internal -= internal & -internal
        return total

    def range_sum(self, left: int, right: int) -> int:
        """Return the sum of values in the inclusive range [left, right].

        Time Complexity: O(log n).
        Space Complexity: O(1).

        Edge cases:
        - Raises ValueError when left > right.
        - Raises IndexError when bounds are outside the array.
        """

        if left > right:
            raise ValueError("left cannot be greater than right")
        self._validate_index(left)
        self._validate_index(right)
        return self.prefix_sum(right) - (self.prefix_sum(left - 1) if left > 0 else 0)

    def _validate_index(self, index: int) -> None:
        if index < 0 or index >= self._size:
            raise IndexError("index is out of bounds")


class NaivePrefixSumArray:
    """Reference implementation using a mutable list."""

    def __init__(self, values: Iterable[int]):
        """Store the values explicitly.

        Time Complexity: O(n).
        Space Complexity: O(n).
        """

        if values is None:
            raise ValueError("values cannot be None")
        self._values = list(values)
        if not self._values:
            raise ValueError("values cannot be empty")

    def add(self, index: int, delta: int) -> None:
        """Apply a point update directly.

        Time Complexity: O(1).
        Space Complexity: O(1).
        """

        self._validate_index(index)
        self._values[index] += delta

    def prefix_sum(self, index: int) -> int:
        """Compute a prefix sum by scanning the array.

        Time Complexity: O(n).
        Space Complexity: O(1).
        """

        self._validate_index(index)
        return sum(self._values[: index + 1])

    def range_sum(self, left: int, right: int) -> int:
        """Compute a range sum by scanning the requested slice.

        Time Complexity: O(n).
        Space Complexity: O(1).
        """

        if left > right:
            raise ValueError("left cannot be greater than right")
        self._validate_index(left)
        self._validate_index(right)
        return sum(self._values[left : right + 1])

    def _validate_index(self, index: int) -> None:
        if index < 0 or index >= len(self._values):
            raise IndexError("index is out of bounds")
