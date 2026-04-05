"""Topological sorting implementations for directed acyclic graphs."""

from __future__ import annotations

from collections import deque
from typing import Iterable, List, Tuple

DirectedEdge = Tuple[int, int]


class KahnTopologicalSorter:
    """Production topological sorter using Kahn's algorithm."""

    def __init__(self, node_count: int, edges: Iterable[DirectedEdge]):
        """Build a directed graph for topological ordering.

        Time Complexity: O(V + E).
        Space Complexity: O(V + E).

        Edge cases:
        - Raises ValueError when node_count <= 0 or edges is None.
        - Raises ValueError when an edge references an invalid node.
        """

        if node_count <= 0:
            raise ValueError("node_count must be positive")
        if edges is None:
            raise ValueError("edges cannot be None")

        self._node_count = node_count
        self._graph = [[] for _ in range(node_count)]
        for source, destination in edges:
            self._validate_node(source)
            self._validate_node(destination)
            self._graph[source].append(destination)

    def sort(self) -> List[int]:
        """Return a topological order for the directed graph.

        Time Complexity: O(V + E).
        Space Complexity: O(V).

        Edge cases:
        - Raises ValueError when the graph contains a cycle.
        """

        indegree = [0] * self._node_count
        for source in range(self._node_count):
            for destination in self._graph[source]:
                indegree[destination] += 1

        queue = deque(node for node, degree in enumerate(indegree) if degree == 0)
        order: List[int] = []

        while queue:
            node = queue.popleft()
            order.append(node)
            for neighbor in self._graph[node]:
                indegree[neighbor] -= 1
                if indegree[neighbor] == 0:
                    queue.append(neighbor)

        if len(order) != self._node_count:
            raise ValueError("graph contains a cycle")
        return order

    def _validate_node(self, node: int) -> None:
        if node < 0 or node >= self._node_count:
            raise ValueError("node is out of bounds")


class NaiveTopologicalSorter:
    """Reference topological sorter using repeated indegree scans."""

    def __init__(self, node_count: int, edges: Iterable[DirectedEdge]):
        """Construct the graph used by the reference implementation.

        Time Complexity: O(V + E).
        Space Complexity: O(V + E).
        """

        self._solver = KahnTopologicalSorter(node_count, edges)

    def sort(self) -> List[int]:
        """Return a topological order using slower repeated scans.

        Time Complexity: O(V^2 + E).
        Space Complexity: O(V).
        """

        graph = self._solver._graph
        node_count = self._solver._node_count
        indegree = [0] * node_count
        for source in range(node_count):
            for destination in graph[source]:
                indegree[destination] += 1

        used = [False] * node_count
        order: List[int] = []

        for _ in range(node_count):
            node = -1
            for candidate in range(node_count):
                if not used[candidate] and indegree[candidate] == 0:
                    node = candidate
                    break

            if node == -1:
                raise ValueError("graph contains a cycle")

            used[node] = True
            order.append(node)
            for neighbor in graph[node]:
                indegree[neighbor] -= 1

        return order
