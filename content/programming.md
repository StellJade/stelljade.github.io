# 编程

> [!TIP] 示例笔记
> 记常用写法和踩过的坑，刷题时随手查。

## Python 刷题常用

### 容器

```python
from collections import deque, Counter, defaultdict
import heapq

q = deque([1, 2]); q.append(3); q.popleft()      # 队列，两端 O(1)
cnt = Counter("banana")                          # {'a': 3, 'n': 2, 'b': 1}
g = defaultdict(list); g[1].append(2)            # 建图很方便

h = []
heapq.heappush(h, 5); heapq.heappush(h, 1)
heapq.heappop(h)                                 # 1，默认小根堆
heapq.heappush(h, -x)                            # 大根堆：存负数
```

### 排序

```python
words.sort(key=len)                              # 按长度
people.sort(key=lambda p: (-p.score, p.name))    # 分数降序，同分按名字升序
sorted(d.items(), key=lambda kv: kv[1])          # 字典按值排序
```

### 二维数组

```python
grid = [[0] * n for _ in range(m)]   # 对
grid = [[0] * n] * m                 # 错！m 行是同一个列表
```

## 常见坑

| 现象 | 原因 | 写法 |
|---|---|---|
| 默认参数越调越长 | 默认参数只创建一次 | `def f(a=None): a = a or []` |
| `-7 // 2` 得 `-4` | 整除向下取整 | 要向零取整用 `int(-7 / 2)` |
| 改了副本原数组也变 | 列表是引用 | `b = a[:]` 或 `copy.deepcopy(a)` |
| 递归太深报错 | 默认递归深度约 1000 | `sys.setrecursionlimit(10**6)` |

## 复杂度直觉

| n 的规模 | 能接受的复杂度 |
|---|---|
| ≤ 20 | O(2ⁿ)，暴力枚举 |
| ≤ 500 | O(n³) |
| ≤ 5000 | O(n²) |
| ≤ 10⁶ | O(n log n) |
| 更大 | O(n) 或 O(log n) |

## 学习记录

- [ ] Python 基础语法过一遍
- [ ] 面向对象：类、继承
- [ ] 文件读写、异常处理
