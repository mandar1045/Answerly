"""Shortest-path algorithms for weighted directed graphs."""

from __future__ import annotations

import heapq
import math
from typing import Iterable, List, Sequence, Tuple

WeightedEdge = Tuple[int, int, int]


class DijkstraShortestPaths:
    """Heap-based Dijkstra implementation for non-negative edge weights."""

    def __init__(self, node_count: int, edges: Iterable[WeightedEdge]):
        """Construct the adjacency list from node and edge definitions.

        Time Complexity: O(V + E).
        Space Complexity: O(V + E).

        Edge cases:
        - Raises ValueError when node_count <= 0 or edges is None.
        - Raises ValueError when any edge references an invalid node or has a
          negative weight, because Dijkstra does not support negative edges.
        """

        if node_count <= 0:
            raise ValueError("node_count must be positive")
        if edges is None:
            raise ValueError("edges cannot be None")

        self._node_count = node_count
        self._graph: List[List[Tuple[int, int]]] = [[] for _ in range(node_count)]
        for source, destination, weight in edges:
            self._validate_edge(source, destination, weight)
            self._graph[source].append((destination, weight))

    def shortest_paths(self, source: int) -> List[float]:
        """Compute the shortest distance from `source` to every node.

        Time Complexity: O((V + E) log V).
        Space Complexity: O(V).

        Edge cases:
        - Raises IndexError when source is out of bounds.
        - Unreachable nodes are returned as math.inf.
        - Handles arbitrarily large positive integer weights.
        """

        self._validate_node(source)
        distances = [math.inf] * self._node_count
        distances[source] = 0
        queue: List[Tuple[float, int]] = [(0, source)]

        while queue:
            current_distance, node = heapq.heappop(queue)
            if current_distance != distances[node]:
                continue

            for neighbor, weight in self._graph[node]:
                candidate = current_distance + weight
                if candidate < distances[neighbor]:
                    distances[neighbor] = candidate
                    heapq.heappush(queue, (candidate, neighbor))

        return distances

    def _validate_node(self, node: int) -> None:
        if node < 0 or node >= self._node_count:
            raise IndexError("node is out of bounds")

    def _validate_edge(self, source: int, destination: int, weight: int) -> None:
        self._validate_node(source)
        self._validate_node(destination)
        if weight < 0:
            raise ValueError("negative weights are not supported")


class QuadraticDijkstra:
    """Reference O(V^2 + E) shortest-path implementation."""

    def __init__(self, node_count: int, edges: Iterable[WeightedEdge]):
        """Construct the adjacency list for the slower reference solution.

        Time Complexity: O(V + E).
        Space Complexity: O(V + E).
        """

        self._solver = DijkstraShortestPaths(node_count, edges)

    def shortest_paths(self, source: int) -> List[float]:
        """Compute shortest paths using repeated linear scans.

        Time Complexity: O(V^2 + E).
        Space Complexity: O(V).
        """

        graph = self._solver._graph
        node_count = self._solver._node_count
        self._solver._validate_node(source)

        distances = [math.inf] * node_count
        visited = [False] * node_count
        distances[source] = 0

        for _ in range(node_count):
            node = -1
            best = math.inf
            for candidate in range(node_count):
                if not visited[candidate] and distances[candidate] < best:
                    best = distances[candidate]
                    node = candidate

            if node == -1:
                break

            visited[node] = True
            for neighbor, weight in graph[node]:
                distances[neighbor] = min(distances[neighbor], distances[node] + weight)

        return distances
