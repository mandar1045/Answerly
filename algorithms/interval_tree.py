"""Interval tree implementations for overlap queries."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Iterable, List, Optional, Sequence, Tuple

Interval = Tuple[int, int]


@dataclass
class _IntervalNode:
    start: int
    end: int
    max_end: int
    left: Optional["_IntervalNode"] = None
    right: Optional["_IntervalNode"] = None


class IntervalTree:
    """Interval tree for efficient overlap searches."""

    def __init__(self, intervals: Iterable[Interval] | None = None):
        """Initialize the interval tree and optionally bulk insert intervals.

        Time Complexity: O(n log n) average across insertions.
        Space Complexity: O(n).

        Edge cases:
        - `intervals=None` creates an empty tree.
        - Raises ValueError for malformed intervals where start > end.
        """

        self._root: Optional[_IntervalNode] = None
        if intervals is not None:
            for interval in intervals:
                self.insert(interval)

    def insert(self, interval: Interval) -> None:
        """Insert a closed interval [start, end] into the tree.

        Time Complexity: O(log n) average, O(n) worst case for an unbalanced tree.
        Space Complexity: O(1) auxiliary because insertion is iterative.
        """

        start, end = self._validate_interval(interval)
        if self._root is None:
            self._root = _IntervalNode(start=start, end=end, max_end=end)
            return

        path: List[_IntervalNode] = []
        node = self._root

        while node is not None:
            path.append(node)
            node.max_end = max(node.max_end, end)

            if start < node.start or (start == node.start and end < node.end):
                if node.left is None:
                    node.left = _IntervalNode(start=start, end=end, max_end=end)
                    break
                node = node.left
            else:
                if node.right is None:
                    node.right = _IntervalNode(start=start, end=end, max_end=end)
                    break
                node = node.right

    def search_overlaps(self, query: Interval) -> List[Interval]:
        """Return all stored intervals that overlap the query interval.

        Time Complexity: O(log n + k) average, where k is the result size.
        Space Complexity: O(n) worst case for the explicit traversal stack.
        """

        start, end = self._validate_interval(query)
        result: List[Interval] = []
        stack: List[_IntervalNode] = []
        if self._root is not None:
            stack.append(self._root)

        while stack:
            node = stack.pop()
            if self._overlaps((node.start, node.end), (start, end)):
                result.append((node.start, node.end))

            if node.right is not None and node.start <= end:
                stack.append(node.right)

            if node.left is not None and node.left.max_end >= start:
                stack.append(node.left)

        return result

    @staticmethod
    def _overlaps(left: Interval, right: Interval) -> bool:
        return left[0] <= right[1] and right[0] <= left[1]

    @staticmethod
    def _validate_interval(interval: Interval) -> Interval:
        if interval is None:
            raise ValueError("interval cannot be None")
        start, end = interval
        if start > end:
            raise ValueError("interval start cannot be greater than end")
        return start, end


class NaiveIntervalIndex:
    """Reference interval search implementation using linear scans."""

    def __init__(self, intervals: Iterable[Interval] | None = None):
        """Initialize the interval list.

        Time Complexity: O(n) for the seed intervals.
        Space Complexity: O(n).
        """

        self._intervals: List[Interval] = []
        if intervals is not None:
            for interval in intervals:
                self.insert(interval)

    def insert(self, interval: Interval) -> None:
        """Append an interval after validation.

        Time Complexity: O(1).
        Space Complexity: O(1) auxiliary.
        """

        start, end = IntervalTree._validate_interval(interval)
        self._intervals.append((start, end))

    def search_overlaps(self, query: Interval) -> List[Interval]:
        """Return all overlaps by checking every interval.

        Time Complexity: O(n).
        Space Complexity: O(k) for the output.
        """

        start, end = IntervalTree._validate_interval(query)
        return [
            interval
            for interval in self._intervals
            if IntervalTree._overlaps(interval, (start, end))
        ]
