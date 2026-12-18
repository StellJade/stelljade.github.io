# 最小二乘拟合

> [!TIP] 一句话
> 一堆点大致排成一条线，但不完全在线上。最小二乘找的是这样一条直线：**所有点到它的竖直距离，平方后加起来最小**。而且不用试，有公式一步算出。

## 1. 它是做什么的

拿一把尺子比着纸上的一串点画一条直线。你会怎么摆尺子？不会去穿过某两个点，而是"**让尺子从点群中间穿过去，上面的点和下面的点差不多平衡**"。

最小二乘（Least Squares）把这个直觉变成了精确的规则：

- 每个点到直线有一个竖直方向的差距，叫**残差**（residual）：$e_i = y_i - (kx_i + b)$；
- 残差有正有负，直接加会抵消，所以先**平方**再加，得到**残差平方和**（SSE，Sum of Squared Errors）；
- 哪条直线的 SSE 最小，哪条就是"最好的直线"。

```fig lsq-residual
caption: 一条直线在点群里来回摆动。红色竖线是残差，红色方块的面积就是残差的平方。右边是 SSE 随斜率变化的曲线——碗底那一点就是最小二乘的答案（这张图用了 7 个点，比下面的动画多一个点 (7, 7.9)）。
```

用在哪：

- **传感器标定**：激光测距读数和真实距离之间的线性修正 $d_{\text{真}} = k \cdot d_{\text{读}} + b$；
- **AGV / 机器人**：把激光打在货架立柱、墙面上的一串点拟合成直线，求出车相对它的角度和距离；
- **数据分析**：销量随时间的趋势线、Excel 里的"添加趋势线"；
- **很多算法的最后一步**：[RANSAC](#/a/ransac) 挑出好点之后、[霍夫](#/a/hough)找到大致位置之后，都要用最小二乘精修一次。[ICP](#/a/icp) 每一轮求旋转平移，本质上也是一个最小二乘问题。

## 2. 看图理解

下面是 6 个点，一步步算出最佳直线。按 ▶ 播放，或者一步步点：

```viz lsq
```

看动画时注意：

```steps
- **第 1 步：求平均**。两条虚线交叉处的紫色点是"重心" $(\bar x, \bar y)$。最佳直线**一定穿过它**（第 4 节会证明）。
- **第 2 步：逐点算离均差**。每个点相对重心的横向偏差 $x - \bar x$、纵向偏差 $y - \bar y$，它们的乘积和平方填进下面的表格。
- **第 3 步：斜率** $k = \dfrac{\sum (x-\bar x)(y - \bar y)}{\sum (x - \bar x)^2}$。分子衡量"x 大的时候 y 是不是也大"，分母衡量 x 本身散得多开。
- **第 4 步：截距** $b = \bar y - k\bar x$，就是让直线穿过重心。
- **检验**：红色方块是残差平方，加起来就是 SSE。任何别的直线 SSE 都会更大。
- 可以**点图上加点**（最多 10 个），或者点「随机点」，看直线怎么跟着变。
```

> [!NOTE] 一个离群点能把线拉多歪？
> 在动画里往右下角 (9, 1) 加一个点试试。平方会把大误差放大：一个误差 5 的点，平方是 25，抵得上 25 个误差 1 的点。所以最小二乘**怕离群点**——这正是 [RANSAC](#/a/ransac) 要解决的问题。

## 3. 手算一遍

用动画里默认的 6 个点：

| # | x | y | x − x̄ | y − ȳ | (x − x̄)(y − ȳ) | (x − x̄)² |
|---|---|---|---|---|---|---|
| 1 | 1 | 2.2 | −2.5 | −2.23 | 5.58 | 6.25 |
| 2 | 2 | 2.8 | −1.5 | −1.63 | 2.45 | 2.25 |
| 3 | 3 | 4.3 | −0.5 | −0.13 | 0.07 | 0.25 |
| 4 | 4 | 4.6 | 0.5 | 0.17 | 0.08 | 0.25 |
| 5 | 5 | 6.2 | 1.5 | 1.77 | 2.65 | 2.25 |
| 6 | 6 | 6.5 | 2.5 | 2.07 | 5.17 | 6.25 |
| Σ | 21 | 26.6 | 0 | 0 | **16.00** | **17.50** |

```steps
- **求平均**：$\bar x = 21 / 6 = 3.5$，$\bar y = 26.6 / 6 \approx 4.4333$（动画里显示 4.43）。
- **逐行算**：比如第 1 行，$x - \bar x = 1 - 3.5 = -2.5$，$y - \bar y = 2.2 - 4.4333 = -2.2333$，乘积 $(-2.5)\times(-2.2333) = 5.5833$，平方 $6.25$。
- **分子**：乘积那一列加起来 $= 16.00$。（巧算：因为 $\sum(x - \bar x) = 0$，分子也等于 $\sum (x-\bar x)\,y = -2.5\times2.2 - 1.5\times2.8 - 0.5\times4.3 + 0.5\times4.6 + 1.5\times6.2 + 2.5\times6.5 = 16$）
- **分母**：平方那一列 $= 6.25 + 2.25 + 0.25 + 0.25 + 2.25 + 6.25 = 17.5$。
- **斜率**：$k = 16 / 17.5 \approx 0.914$。
- **截距**：$b = \bar y - k\bar x = 4.4333 - 0.9143\times3.5 = 4.4333 - 3.2 \approx 1.233$。
- **结果**：$y = 0.914x + 1.233$，和动画第 4 步一致。
```

再算一下残差，检验 SSE：

| x | y | 拟合值 ŷ = 0.914x + 1.233 | 残差 y − ŷ | 残差² |
|---|---|---|---|---|
| 1 | 2.2 | 2.148 | 0.052 | 0.0027 |
| 2 | 2.8 | 3.062 | −0.262 | 0.0686 |
| 3 | 4.3 | 3.976 | 0.324 | 0.1049 |
| 4 | 4.6 | 4.890 | −0.290 | 0.0844 |
| 5 | 6.2 | 5.805 | 0.395 | 0.1562 |
| 6 | 6.5 | 6.719 | −0.219 | 0.0480 |
| Σ | | | **0.000** | **0.465** |

残差加起来正好是 0（上下平衡），平方和 $\text{SSE} \approx 0.465$，和动画最后一帧一样。

> [!NOTE] 拟合得好不好：R²
> $y$ 本身的波动是 $\sum (y - \bar y)^2 \approx 15.093$，直线解释不了的只剩 0.465。$R^2 = 1 - 0.465 / 15.093 \approx 0.969$，说明 96.9% 的变化都被这条直线解释了。

## 4. 数学原理

### 目标函数

要找 $k$、$b$，让残差平方和最小：

```math
E(k, b) = \sum_{i=1}^{n} \left( y_i - k x_i - b \right)^2
```

$E$ 是 $k$、$b$ 的二次函数，形状像一个碗（上面配图右边那条曲线），碗底只有一个，在那里两个偏导数都等于 0。

### 对 b 求偏导

```math
\frac{\partial E}{\partial b} = -2\sum_{i=1}^{n} \left( y_i - k x_i - b \right) = 0
```

```math
\sum y_i - k\sum x_i - n b = 0 \quad \Rightarrow \quad b = \bar y - k \bar x
```

这就是"**直线一定穿过重心**"：把 $x = \bar x$ 代进去，$y = k\bar x + b = \bar y$。顺便也说明**残差之和为 0**（就是上面第一个式子）。

### 对 k 求偏导

```math
\frac{\partial E}{\partial k} = -2\sum_{i=1}^{n} x_i \left( y_i - k x_i - b \right) = 0
```

把 $b = \bar y - k\bar x$ 代进去，整理：

```math
\sum x_i y_i - n\bar x \bar y = k \left( \sum x_i^2 - n \bar x^2 \right)
```

```math
k = \frac{\sum x_i y_i - n\bar x\bar y}{\sum x_i^2 - n\bar x^2} = \frac{\sum (x_i - \bar x)(y_i - \bar y)}{\sum (x_i - \bar x)^2}
```

代数字验证：$\sum x_i y_i = 2.2 + 5.6 + 12.9 + 18.4 + 31 + 39 = 109.1$，$n\bar x\bar y = 6 \times 3.5 \times 4.4333 = 93.1$，分子 $= 16$；$\sum x_i^2 = 91$，$n\bar x^2 = 73.5$，分母 $= 17.5$。和表格一样。

### 矩阵形式

把 $n$ 个方程 $kx_i + b = y_i$ 摞起来写成矩阵 $A\theta \approx y$：

```math
A = \begin{bmatrix} x_1 & 1 \\ x_2 & 1 \\ \vdots & \vdots \\ x_n & 1 \end{bmatrix} \qquad \theta = \begin{bmatrix} k \\ b \end{bmatrix} \qquad y = \begin{bmatrix} y_1 \\ y_2 \\ \vdots \\ y_n \end{bmatrix}
```

方程比未知数多，一般没有精确解，最小二乘解满足**正规方程**（normal equation）：

```math
A^{\mathrm{T}}A \begin{bmatrix} k \\ b \end{bmatrix} = A^{\mathrm{T}}y \quad \Rightarrow \quad \begin{bmatrix} k \\ b \end{bmatrix} = (A^{\mathrm{T}}A)^{-1}A^{\mathrm{T}}y
```

展开就是上面两个偏导方程。代入例子：

```math
A^{\mathrm{T}}A = \begin{bmatrix} \sum x^2 & \sum x \\ \sum x & n \end{bmatrix} = \begin{bmatrix} 91 & 21 \\ 21 & 6 \end{bmatrix} \qquad A^{\mathrm{T}}y = \begin{bmatrix} \sum xy \\ \sum y \end{bmatrix} = \begin{bmatrix} 109.1 \\ 26.6 \end{bmatrix}
```

```math
(A^{\mathrm{T}}A)^{-1} = \frac{1}{91\times6 - 21^2}\begin{bmatrix} 6 & -21 \\ -21 & 91 \end{bmatrix} = \frac{1}{105}\begin{bmatrix} 6 & -21 \\ -21 & 91 \end{bmatrix}
```

```math
k = \frac{6\times109.1 - 21\times26.6}{105} = \frac{96}{105} \approx 0.914 \qquad b = \frac{-21\times109.1 + 91\times26.6}{105} = \frac{129.5}{105} \approx 1.233
```

结果完全一致。矩阵形式的好处是**换模型不换公式**：拟合抛物线 $y = ax^2 + bx + c$，只要把 $A$ 的每一行改成 $[x_i^2,\ x_i,\ 1]$；拟合平面 $z = ax + by + c$，每一行改成 $[x_i,\ y_i,\ 1]$。

### 为什么是"平方"

- **可导**：平方处处光滑，求导令为 0 就有闭式解；绝对值在 0 点不可导，没这么方便。
- **符合高斯噪声**：如果误差服从正态分布，最小二乘解就是最大似然估计。
- **代价**：平方放大大误差，对离群点非常敏感。有离群点时用 [RANSAC](#/a/ransac) 先剔除，或者换成 Huber 之类的鲁棒损失。

> [!TIP] 竖直距离 vs 垂直距离
> 这里最小化的是**竖直方向**的距离（认为 x 是准的、只有 y 有误差）。如果 x、y 都有误差（比如激光点的坐标），应该最小化点到直线的**垂直距离**，叫总体最小二乘（Total Least Squares），可以用 PCA / SVD 求：直线方向就是点云协方差最大的特征向量。

## 5. 代码实现

### 纯 Python：照公式写

```python
def fit_line(xs, ys):
    n = len(xs)
    mx = sum(xs) / n                     # x 的平均
    my = sum(ys) / n                     # y 的平均
    sxy = sum((x - mx) * (y - my) for x, y in zip(xs, ys))   # 分子：离均差乘积之和
    sxx = sum((x - mx) ** 2 for x in xs)                     # 分母：x 离均差平方和
    k = sxy / sxx                        # 斜率
    b = my - k * mx                      # 截距：让直线穿过重心
    sse = sum((y - (k * x + b)) ** 2 for x, y in zip(xs, ys))  # 残差平方和
    return k, b, sse

xs = [1, 2, 3, 4, 5, 6]
ys = [2.2, 2.8, 4.3, 4.6, 6.2, 6.5]
k, b, sse = fit_line(xs, ys)
print(round(k, 3), round(b, 3), round(sse, 3))   # 0.914 1.233 0.465
```

### NumPy：矩阵形式

```python
import numpy as np

x = np.array([1, 2, 3, 4, 5, 6], float)
y = np.array([2.2, 2.8, 4.3, 4.6, 6.2, 6.5])

A = np.column_stack([x, np.ones_like(x)])     # 每行 [x_i, 1]
kb = np.linalg.inv(A.T @ A) @ A.T @ y         # 照公式 (AᵀA)⁻¹Aᵀy，教学用
print(kb)                                     # [0.91428571 1.23333333]

kb, res, rank, sv = np.linalg.lstsq(A, y, rcond=None)   # 实际用这个：数值更稳定，不显式求逆
print(kb, res)                                # 约 [0.914 1.233] [0.465]，res 就是 SSE
```

### 实际项目里：一行搞定

```python
import numpy as np
k, b = np.polyfit(x, y, 1)            # 1 次多项式 = 直线，返回 [k, b]
a2, a1, a0 = np.polyfit(x, y, 2)      # 2 次 = 抛物线，同样是最小二乘

from sklearn.linear_model import LinearRegression
m = LinearRegression().fit(x.reshape(-1, 1), y)
print(m.coef_, m.intercept_)          # [0.91428571] 1.2333333333333336（约）

import cv2
vx, vy, x0, y0 = cv2.fitLine(np.column_stack([x, y]).astype(np.float32), cv2.DIST_L2, 0, 0.01, 0.01).ravel()
# fitLine 用的是"垂直距离"（总体最小二乘），返回方向向量和线上一点，竖直线也能拟合
```

## 6. 小结与练习

| 方法 | 最小化什么 | 优点 | 缺点 |
|---|---|---|---|
| 普通最小二乘 | 竖直距离² 之和 | 公式一步出，快 | 怕离群点，竖直线不行 |
| 总体最小二乘（PCA） | 垂直距离² 之和 | x、y 平等，任意方向 | 同样怕离群点 |
| 加权最小二乘 | 每个点误差² × 权重 | 可信的点说话更算数 | 要知道权重 |
| RANSAC + 最小二乘 | 先剔坏点，再最小二乘 | 抗离群点 | 要调阈值，有随机性 |

- 目标 $E = \sum (y_i - kx_i - b)^2$，对 $k$、$b$ 求偏导令为 0 得闭式解。
- $k = \sum(x - \bar x)(y - \bar y) / \sum(x - \bar x)^2$，$b = \bar y - k\bar x$，直线必过重心，残差和为 0。
- 矩阵形式 $(A^{\mathrm{T}}A)^{-1}A^{\mathrm{T}}y$ 通用于任何"参数线性"的模型；实际用 `lstsq` 而不是显式求逆。

**练习**

- [ ] 三个点 (0, 1)、(1, 3)、(2, 5) 的最小二乘直线是什么？SSE 多少？（答案：$y = 2x + 1$，三点正好共线，SSE = 0）
- [ ] 在默认 6 个点基础上加一个点 (7, 7.9)（就是上面配图用的数据），重新算 $k$、$b$。（答案：$\bar x = 4$，$\bar y = 34.5/7 \approx 4.929$，分子 $= 26.4$，分母 $= 28$，$k \approx 0.943$，$b \approx 1.157$）
- [ ] 证明残差和为 0 只需要模型里有常数项 $b$。（提示：就是 $\partial E/\partial b = 0$ 那个式子）
- [ ] 用矩阵形式拟合抛物线 $y = ax^2 + bx + c$，写出 $A$ 的第 $i$ 行。（答案：$[x_i^2,\ x_i,\ 1]$）
- [ ] 接着学：[RANSAC 鲁棒拟合](#/a/ransac) → [ICP 点云配准](#/a/icp)
