"""Production-grade algorithm library with reference implementations."""

from .dijkstra import DijkstraShortestPaths, QuadraticDijkstra
from .fenwick_tree import FenwickTree, NaivePrefixSumArray
from .interval_tree import IntervalTree, NaiveIntervalIndex
from .lru_cache import BruteForceLRUCache, LRUCache
from .primes import NaivePrimeChecker, PrimeSieve
from .segment_tree import NaiveRangeArray, SegmentTreeLazyPropagation
from .string_matching import KMPMatcher, NaiveStringMatcher
from .topological_sort import KahnTopologicalSorter, NaiveTopologicalSorter
from .trie import NaivePrefixDictionary, Trie
from .union_find import NaiveDisjointSet, UnionFind

__all__ = [
    "BruteForceLRUCache",
    "DijkstraShortestPaths",
    "FenwickTree",
    "IntervalTree",
    "KMPMatcher",
    "KahnTopologicalSorter",
    "LRUCache",
    "NaiveDisjointSet",
    "NaiveIntervalIndex",
    "NaivePrefixDictionary",
    "NaivePrefixSumArray",
    "NaivePrimeChecker",
    "NaiveRangeArray",
    "NaiveStringMatcher",
    "NaiveTopologicalSorter",
    "PrimeSieve",
    "QuadraticDijkstra",
    "SegmentTreeLazyPropagation",
    "Trie",
    "UnionFind",
]
