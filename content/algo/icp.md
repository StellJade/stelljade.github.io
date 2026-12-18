# ICP 点云配准

> [!TIP] 一句话
> 两片点云是同一个东西，但一片转了个角度、挪了个位置。ICP 反复做三件事：**每个点找离它最近的点当"同伴" → 算出让同伴们最贴合的旋转和平移 → 挪过去**，直到不再动为止。

## 1. 它是做什么的

想象你手里有一块拼图，要把它按进拼图板上对应的空位。你会怎么做？先大致放上去，看看哪里没对齐，**稍微转一转、推一推**，再看，再调……几下就严丝合缝了。

ICP（Iterative Closest Point，迭代最近点）就是这个过程的数学版。手里有两片点云：

- **目标**（target）：已知的形状，比如地图里的墙角、托盘的标准模板；
- **源**（source）：传感器刚扫到的同一个东西，但位置和角度跟目标对不上。

ICP 要求出一个**刚体变换**（rigid transform，只转不变形）：旋转 $R$ + 平移 $t$，让源挪过去之后和目标重合。求出来的 $R$、$t$ 就是"传感器相对这个东西在哪、朝哪"。

```fig icp-idea
caption: 蓝点是目标，橙点是源。每一轮：先让每个橙点连向最近的蓝点（灰线），再按"最佳旋转 + 平移"整体挪过去。几轮之后两者重合。
```

用在哪：

- **AGV 托盘 / 料笼识别**：激光或深度相机扫到托盘前脸的点，和事先采好的**托盘模板**做 ICP，直接得到托盘相对货叉的 x、y 和偏航角，用来修正入叉；
- **激光定位与 SLAM**：当前一帧激光和地图（或上一帧）做 ICP，算出机器人走了多远、转了多少；
- **三维重建**：多个角度扫描的点云拼成一个完整模型；
- **工业检测**：把扫描件和 CAD 模型对齐，看哪里加工有偏差。

## 2. 看图理解

下面是一个二维例子：一条像"墙角 + 斜边"的折线轮廓。**蓝点**是地图上的轮廓，每 0.2 采一个点，密密的；**橙点**是传感器扫到的同一个轮廓，每 0.9 才一个点，而且起点也错开了——两边**点数不同、位置也不是一一对应**的，这和真实情况一样。源还被转了 32°、平移了 (2.4, 1.6)，加了一点噪声。

```viz icp
```

看动画时注意：

```steps
- **① 找对应**：每个橙点去找**离它最近**的蓝点（灰线），暂时当作"同一个点"。一开始源和目标差得远，很多灰线连错了——没关系。
- **求中心**：两个 × 分别是"源点的中心"和"它们对应的蓝点的中心"。平移主要就是把前者挪到后者。
- **② 求变换并挪过去**：按公式一步算出最佳旋转角和平移量，所有橙点一起挪（淡色的是挪之前的位置）。
- **再来一轮**：挪过去后离得更近了，重新找最近点，连错的就少了，再算再挪……
- **收敛**：大约十几轮后，每轮的旋转、平移几乎为 0，平均距离降到 0.065 左右——剩下的只是噪声和"橙点落在两个蓝点之间"的采样误差，不会再降到 0。
```

> [!NOTE] 为什么地图点要比扫描点密
> 动画里故意让蓝点比橙点密。如果两边都一样稀（比如都是每 0.9 一个点，但起点错开），橙点"最近的蓝点"永远差半格，ICP 很容易沿着形状**滑半格**、卡在一个"看起来也挺贴合"的错误位置（局部最优）。所以实际中地图 / 模板点通常比扫描点密，或者改用"点到线、点到面"的距离（第 4 节）。

## 3. 手算一遍

ICP 每一轮最核心的一步是：**已知对应关系，求最佳旋转平移**。这一步有闭式解，我们手算一次。给 3 对已经配好的二维点：

| 对 | 源点 $p_i$ | 目标点 $q_i$ |
|---|---|---|
| 1 | (0, 0) | (3, 1) |
| 2 | (5, 0) | (7, 4) |
| 3 | (1, 3) | (2, 4) |

```steps
- **求质心**：$\bar p = \left(\frac{0+5+1}{3}, \frac{0+0+3}{3}\right) = (2, 1)$，$\bar q = \left(\frac{3+7+2}{3}, \frac{1+4+4}{3}\right) = (4, 3)$。
- **去质心**：每个点减去自己那一组的质心。$a_i = p_i - \bar p$：$(-2, -1)$、$(3, -1)$、$(-1, 2)$；$b_i = q_i - \bar q$：$(-1, -2)$、$(3, 1)$、$(-2, 1)$。去掉质心后，平移就没了，只剩旋转要求。
- **算两个和**：$S_c = \sum (a_x b_x + a_y b_y)$（点积，像"cos"），$S_s = \sum (a_x b_y - a_y b_x)$（叉积，像"sin"）。逐对见下表：$S_c = 4 + 8 + 4 = 16$，$S_s = 3 + 6 + 3 = 12$。
- **求旋转角**：$\theta = \operatorname{atan2}(S_s, S_c) = \operatorname{atan2}(12, 16) \approx 36.87°$。这里 $\cos\theta = 16/20 = 0.8$，$\sin\theta = 12/20 = 0.6$。
- **求平移**：$t = \bar q - R\bar p$。先转质心：$R\bar p = (0.8\times2 - 0.6\times1,\ 0.6\times2 + 0.8\times1) = (1, 2)$，所以 $t = (4, 3) - (1, 2) = (3, 1)$。
- **验算**：$R p_2 + t = (0.8\times5,\ 0.6\times5) + (3, 1) = (4, 3) + (3, 1) = (7, 4) = q_2$ ✓；$R p_3 + t = (0.8 - 1.8,\ 0.6 + 2.4) + (3, 1) = (-1, 3) + (3, 1) = (2, 4) = q_3$ ✓。
```

| 对 | $a_i$ | $b_i$ | 点积 $a_x b_x + a_y b_y$ | 叉积 $a_x b_y - a_y b_x$ |
|---|---|---|---|---|
| 1 | (−2, −1) | (−1, −2) | 2 + 2 = 4 | 4 − 1 = 3 |
| 2 | (3, −1) | (3, 1) | 9 − 1 = 8 | 3 + 3 = 6 |
| 3 | (−1, 2) | (−2, 1) | 2 + 2 = 4 | −1 + 4 = 3 |
| Σ | | | **16** | **12** |

结果：旋转 36.87°、平移 (3, 1)，三个点完全重合，误差为 0。真实数据有噪声、对应也不全对，所以误差不会是 0，而且要**反复迭代**。

> [!NOTE] 对应关系从哪来
> 手算时对应是给好的。真正的 ICP 里，对应是"找最近点"猜出来的，一开始会猜错很多。但只要大方向对，每挪一次都会更近一点，猜对的就更多——这就是"迭代"的意义。

## 4. 数学原理

### 目标函数

源点 $p_i$，它当前对应的目标点 $q_i$，要找旋转 $R$ 和平移 $t$：

```math
E(R, t) = \sum_{i=1}^{n} \left\| R\,p_i + t - q_i \right\|^2
```

ICP 交替做两步，每一步都让 $E$ 变小（至少不变大）：

```steps
- **固定变换，更新对应**：对每个 $p_i$，在目标里找最近的点当 $q_i$。换成更近的点，$E$ 只会变小。
- **固定对应，更新变换**：解上面的最小化问题，求最优 $R$、$t$。这是一个[最小二乘](#/a/lsq)问题，有闭式解。
- **判断收敛**：变换量（或 $E$ 的下降量）小于阈值，或者达到最大迭代次数，就停。
```

因为 $E$ 每步单调不增、又不会小于 0，所以 ICP **一定会收敛**——但只保证收敛到**某个局部最优**。

### 先求平移

对 $t$ 求导令为 0：

```math
\frac{\partial E}{\partial t} = 2\sum_{i} \left( R\,p_i + t - q_i \right) = 0 \quad \Rightarrow \quad t = \bar q - R\,\bar p
```

也就是"**转完之后，两个质心要重合**"。把 $t$ 代回去，记 $a_i = p_i - \bar p$，$b_i = q_i - \bar q$，问题变成只求旋转：

```math
E(R) = \sum_i \left\| R\,a_i - b_i \right\|^2 = \sum_i \|a_i\|^2 + \sum_i \|b_i\|^2 - 2\sum_i b_i^{\mathrm{T}} R\,a_i
```

前两项和 $R$ 无关（旋转不改变长度），所以**最小化 $E$ 等于最大化** $\sum_i b_i^{\mathrm{T}} R\,a_i$。

### 二维：一个 atan2 搞定

二维旋转 $R = \begin{bmatrix}\cos\theta & -\sin\theta \\ \sin\theta & \cos\theta\end{bmatrix}$，展开：

```math
b_i^{\mathrm{T}} R\,a_i = \cos\theta\,(a_x b_x + a_y b_y) + \sin\theta\,(a_x b_y - a_y b_x)
```

求和后就是 $S_c\cos\theta + S_s\sin\theta$。它等于 $\sqrt{S_c^2 + S_s^2}\cos(\theta - \varphi)$，在 $\theta = \varphi$ 时最大：

```math
\theta = \operatorname{atan2}\left( \sum_i (a_x b_y - a_y b_x),\ \sum_i (a_x b_x + a_y b_y) \right)
```

这就是手算用的公式，也是动画里每一轮在算的东西。

### 三维：SVD 解法

三维旋转没法用一个角度表示，用奇异值分解（SVD，Singular Value Decomposition）：

```math
H = \sum_i a_i\, b_i^{\mathrm{T}} \quad (3\times3) \qquad H = U\Sigma V^{\mathrm{T}} \qquad R = V U^{\mathrm{T}}
```

如果算出来 $\det R = -1$（得到的是镜像，不是旋转），把 $V$ 的最后一列取反再算一次。然后照样 $t = \bar q - R\bar p$。这个方法叫 Kabsch / Umeyama 算法，二维时它和 atan2 公式给出同一个结果。

### 局部最优：初值很重要

"找最近点"是个贪心的猜测。如果一开始差得太远（比如转了 90°），最近点几乎全是错的，ICP 会**很自信地收敛到一个错误位置**：

- **初值要好**：AGV 上一般用里程计 / 上一帧的结果 / 感知点的理论位置当初值，只让 ICP 修最后几厘米、几度；
- **先粗后精**：差得远时先用特征匹配 + [RANSAC](#/a/ransac) 求个粗略位姿，再交给 ICP 精修；
- **剔除坏对应**：距离超过阈值（`max_correspondence_distance`）的配对直接不要。错误的配对就像离群点，会把结果拉歪：

```fig ransac-vs-lsq
caption: 求变换那一步本质是最小二乘，错误的对应点就像图中右上角的离群点，会把结果拉歪（红虚线）。所以 ICP 通常会丢掉距离太远的配对，或者用鲁棒的权重。
```

### 常见变体

| 变体 | 误差怎么算 | 特点 |
|---|---|---|
| 点到点（point-to-point） | 源点到最近目标点的距离 | 最简单，本页讲的就是它 |
| 点到线 / 点到面（point-to-plane） | 源点到目标点所在切线 / 切面的距离 | 允许沿着墙面"滑动"，收敛快很多，不怕采样位置错开 |
| GICP | 两边都用局部协方差 | 更鲁棒，计算更重 |
| NDT | 目标用网格内的正态分布表示 | 激光定位常用，不需要逐点找最近点 |

找最近点是 ICP 最耗时的部分，暴力找是 $O(nm)$，实际都用 **kd 树**（kd-tree）把每次查询降到约 $O(\log m)$。

## 5. 代码实现

### NumPy：已知对应，求最佳变换（就是手算那一步）

```python
import numpy as np

def best_rigid_2d(P, Q):
    """P、Q: N×2，已经一一对应。返回 θ(弧度)、R、t，使 R @ p + t ≈ q"""
    pc, qc = P.mean(axis=0), Q.mean(axis=0)          # ① 质心
    A, B = P - pc, Q - qc                            # ② 去质心
    s_cos = np.sum(A[:, 0] * B[:, 0] + A[:, 1] * B[:, 1])   # 点积之和
    s_sin = np.sum(A[:, 0] * B[:, 1] - A[:, 1] * B[:, 0])   # 叉积之和
    th = np.arctan2(s_sin, s_cos)                    # ③ 旋转角
    R = np.array([[np.cos(th), -np.sin(th)],
                  [np.sin(th),  np.cos(th)]])
    t = qc - R @ pc                                  # ④ 平移：转完后质心重合
    return th, R, t

P = np.array([[0, 0], [5, 0], [1, 3]], float)
Q = np.array([[3, 1], [7, 4], [2, 4]], float)
th, R, t = best_rigid_2d(P, Q)
print(round(np.degrees(th), 2), t.round(3))   # 36.87 [3. 1.]
```

### NumPy：完整的 ICP 循环

```python
def icp_2d(src, dst, iters=30, tol=1e-6):
    cur = src.copy()
    R_all, t_all = np.eye(2), np.zeros(2)            # 累计的总变换
    for i in range(iters):
        d = np.linalg.norm(cur[:, None, :] - dst[None, :, :], axis=2)  # 每个源点到每个目标点的距离
        j = d.argmin(axis=1)                         # ① 找最近点（暴力，大数据用 kd 树）
        err = d[np.arange(len(cur)), j].mean()       # 当前平均距离
        th, R, t = best_rigid_2d(cur, dst[j])        # ② 求这一轮的最佳变换
        cur = cur @ R.T + t                          # ③ 挪过去
        R_all, t_all = R @ R_all, R @ t_all + t      # 累乘到总变换上
        if abs(th) < tol and np.linalg.norm(t) < tol:
            break                                    # ④ 几乎不动了，收敛
    return R_all, t_all, err, i + 1

# 目标：L 形墙角；源：同一组点转 10°、平移 (0.3, 0.2)
T = np.array([[0, k] for k in range(5)] + [[k, 0] for k in range(1, 7)], float)
a = np.deg2rad(10)
Rf = np.array([[np.cos(a), -np.sin(a)], [np.sin(a), np.cos(a)]])
S = T @ Rf.T + [0.3, 0.2]

R, t, err, n = icp_2d(S, T)
print(round(np.degrees(np.arctan2(R[1, 0], R[0, 0])), 2), t.round(3), round(err, 6), n)
# 约 -10.0 [-0.33  -0.145] 0.0 2  → 把源转回 -10°，平移是原平移的逆；初值好、对应一次就全找对，2 轮收敛
```

这个例子里源和目标是**同一组点**，所以一步就对齐了。把转角改成 40°、或者让源点和目标点的采样位置错开，就能看到需要很多轮、甚至收敛到错误位置。

### 实际项目里：Open3D

```python
import open3d as o3d, numpy as np

src = o3d.io.read_point_cloud('scan.pcd')              # 传感器扫到的点
dst = o3d.io.read_point_cloud('pallet_template.pcd')   # 托盘模板 / 地图
init = np.eye(4)                                       # 初值：里程计、上一帧结果或理论位姿

reg = o3d.pipelines.registration.registration_icp(
    src, dst,
    max_correspondence_distance=0.05,                  # 超过 5 cm 的配对不要
    init=init,
    estimation_method=o3d.pipelines.registration.TransformationEstimationPointToPoint(),
    criteria=o3d.pipelines.registration.ICPConvergenceCriteria(max_iteration=50))
print(reg.fitness, reg.inlier_rmse)   # 有配对的点占比、配对点的均方根误差，用来判断配得好不好
print(reg.transformation)             # 4×4 变换矩阵：左上 3×3 是 R，右列是 t

# 点到面 ICP：目标先估计法向量，通常收敛更快更准
dst.estimate_normals(o3d.geometry.KDTreeSearchParamHybrid(radius=0.05, max_nn=30))
reg2 = o3d.pipelines.registration.registration_icp(
    src, dst, 0.05, init,
    o3d.pipelines.registration.TransformationEstimationPointToPlane())
```

> [!TIP] 怎么判断配准成功
> 别只看迭代停没停。看 `fitness`（有多少点找到了配对，越接近 1 越好）和 `inlier_rmse`（配对点的平均误差，越小越好），两个都过线才可信。ICP 收敛到局部最优时，往往也会"正常结束"。

## 6. 小结与练习

| 步骤 | 做什么 | 公式 / 工具 |
|---|---|---|
| 找对应 | 每个源点找最近的目标点 | kd 树 |
| 求平移 | 质心对齐 | $t = \bar q - R\bar p$ |
| 求旋转（2D） | 去质心后，点积和、叉积和 | $\theta = \operatorname{atan2}(S_s, S_c)$ |
| 求旋转（3D） | 协方差矩阵做 SVD | $R = VU^{\mathrm{T}}$ |
| 迭代 | 挪过去，重复，直到变换很小 | 单调收敛到局部最优 |

- ICP = 反复"**找最近点 → 求最佳刚体变换 → 移动**"，每一步都让误差不增，所以一定收敛，但只是局部最优。
- 已知对应时，最佳变换有闭式解：平移让质心重合，旋转用 atan2（2D）或 SVD（3D）。
- 初值要好、目标点要密（或用点到面）、远距离配对要剔除，才能避免卡在错误位置。

**练习**

- [ ] 源点 (1, 0)、(0, 1)，对应目标点 (0, 1)、(−1, 0)，求旋转角和平移。（答案：质心 (0.5, 0.5) 和 (−0.5, 0.5)；$a$ = (0.5, −0.5)、(−0.5, 0.5)，$b$ = (0.5, 0.5)、(−0.5, −0.5)；点积和 0，叉积和 1；θ = 90°，$t = (-0.5, 0.5) - R(0.5, 0.5) = (-0.5, 0.5) - (-0.5, 0.5) = (0, 0)$）
- [ ] 手算例子里，如果把第 3 对的目标点写错成 (2, 5)，结果还会完全对齐吗？（答案：不会，这一对变成了"坏对应"，求出的是让三对总误差最小的折中，三个点都对不准）
- [ ] 把 `icp_2d` 例子的转角改成 40°，看看还能不能对齐、要几轮。（提示：最近点开始大量配错，可能收敛到错误位置）
- [ ] 用 `scipy.spatial.cKDTree(dst).query(cur)` 替换暴力找最近点，比较 1 万个点时的速度。
- [ ] 接着学：[最小二乘拟合](#/a/lsq) → [RANSAC 鲁棒拟合](#/a/ransac)
