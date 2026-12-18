# Sobel 边缘检测

> [!TIP] 一句话
> 用两个 3×3 的小核，分别量一量每个像素**左右**亮度差多少、**上下**亮度差多少，再合成"变化有多猛、往哪边变"。变化猛的地方，就是边缘。

## 1. 它是做什么的

想象你拿铅笔给一张照片描轮廓：你会把笔落在哪？一定是**颜色突然变了的地方**——白墙和黑门框的交界、托盘和地面的交界。平坦的墙面中间，你不会画线。

电脑也是这么想的。图片是一张数字表（每格一个亮度），沿着一行像素看过去，亮度大部分时候平平的，到了边缘处会**突然一跳**。"跳得多猛"就是亮度的**变化率**，数学上叫**梯度**（gradient）。

```fig edge-profile
caption: 横着取一行像素（上面的色条），蓝线是亮度，红线是亮度的变化率。边缘处亮度一跳，变化率就冒出一个尖峰——找边缘 = 找变化率大的地方。
```

Sobel 算子（Sobel operator）就是专门算这个变化率的工具。它本质上就是[卷积](#/a/conv)：换上两张特别设计的权重表，一张量左右变化，一张量上下变化。

用在哪：

- **轮廓提取**：Canny 边缘检测的第一步就是 Sobel；拍照 App 的"素描"滤镜也是它。
- **自动驾驶 / AGV**：车道线、货架横梁、托盘边沿在图像里都是强边缘，先用 Sobel 找出来，再交给[霍夫直线变换](#/a/hough)去连成直线。
- **二维码 / 标签定位**：黑白交界非常密集的区域，梯度特别大。

先感受一下它在一张图上的效果（点按钮切换）：

```fig filter-demo
kernels: none,sobelx,sobely,sobel
default: sobel
caption: Sobel X 只对竖直的边有反应（左右有亮度差），Sobel Y 只对水平的边有反应，"Sobel 幅值"把两个合起来，所有方向的边都亮了。
```

## 2. 看图理解

下面是一张 7×7 的小图：四周亮度 1，中间一块 3×3 的亮方块亮度 9。我们用 Sobel 的两个核在上面滑，算出每个位置的 $G_x$、$G_y$、合成强度 $|G|$ 和方向箭头：

```viz sobel
```

看动画时注意：

```steps
- **左边橙框**是当前盖住的 3×3 窗口。第一个位置会把 $G_x$、$G_y$ 的乘法逐项写出来。
- **Gx 图**：红色是正值（右边比左边亮），蓝色是负值（左边比右边亮）。亮方块的**左边框**是红的、**右边框**是蓝的。
- **Gy 图**同理，看的是上下：亮方块的**上边框**为正（下面比上面亮），**下边框**为负。
- **|G| 图**：把两个合成一个强度，亮方块的一圈边框都变亮了，中间（全是 9）和外面（全是 1）都是 0——平坦的地方没有边。
- **箭头**是梯度方向 $\operatorname{atan2}(G_y, G_x)$，永远指向**变亮的那一侧**，并且和边缘**垂直**。四个角上的箭头是斜 45° 的。
```

> [!NOTE] 为什么输出是 5×5
> 和卷积一样，不补边时 3×3 的窗口在 7×7 的图上只能放 5×5 个位置。实际库函数会自动补边，输出和输入一样大。

Sobel 对噪声很敏感：噪点本身就是"一个像素和邻居不一样"，梯度也大。加点噪声再看：

```fig filter-demo
kernels: none,sobelx,sobel
default: sobel
noise: 70
caption: 原图加了噪声后，Sobel 幅值图上到处是麻点。所以实际使用时通常先做一次高斯模糊，再求梯度。
```

## 3. 手算一遍

拿一个真实一点的 3×3 像素块，右下角亮、左上角暗（一条斜着的边）：

```math
I = \begin{bmatrix} 50&50&150 \\ 50&100&200 \\ 100&200&200 \end{bmatrix} \qquad K_x = \begin{bmatrix} -1&0&1 \\ -2&0&2 \\ -1&0&1 \end{bmatrix} \qquad K_y = \begin{bmatrix} -1&-2&-1 \\ 0&0&0 \\ 1&2&1 \end{bmatrix}
```

```steps
- **算 $G_x$（右减左）**：$K_x$ 中间一列是 0，只看左右两列。右列加权：$1\times150 + 2\times200 + 1\times200 = 750$；左列加权：$1\times50 + 2\times50 + 1\times100 = 250$。所以 $G_x = 750 - 250 = 500$。
- **算 $G_y$（下减上）**：$K_y$ 中间一行是 0，只看上下两行。下行加权：$1\times100 + 2\times200 + 1\times200 = 700$；上行加权：$1\times50 + 2\times50 + 1\times150 = 300$。所以 $G_y = 700 - 300 = 400$。
- **合成强度**：$|G| = \sqrt{500^2 + 400^2} = \sqrt{250000 + 160000} = \sqrt{410000} \approx 640.3$。
- **算方向**：$\theta = \operatorname{atan2}(400, 500) = \arctan 0.8 \approx 38.7°$。图像的 y 轴朝下，所以这个方向是"往右、稍微往下"——正好指向右下角的亮区。
- **判断**：设阈值 200，$640.3 > 200$，这个中心像素是边缘点；边缘本身的走向和梯度垂直，是从右上到左下的斜线。
```

把中间结果整理成表：

| 量 | 算式 | 结果 |
|---|---|---|
| $G_x$ | 右列加权 750 − 左列加权 250 | 500 |
| $G_y$ | 下行加权 700 − 上行加权 300 | 400 |
| 强度 | 根号下 500² + 400² | ≈ 640.3 |
| 方向 | atan2(400, 500) | ≈ 38.7° |
| 换算成"每像素变化" | 500 ÷ 8 | 62.5 |

最后一行的意思：Sobel 的权重加起来左右各是 4，跨度又是 2 个像素，所以 $G_x$ 是真实斜率的 $4 \times 2 = 8$ 倍。左列加权平均 $250/4 = 62.5$，右列 $750/4 = 187.5$，隔 2 格差 125，每格差 62.5——对上了。

> [!NOTE] 对照动画验算
> 动画第一个位置盖住的是 $\begin{bmatrix}1&1&1\\1&1&1\\1&1&9\end{bmatrix}$。右列加权 $1+2+9=12$，左列 $1+2+1=4$，$G_x = 8$；下行加权 $1+2+9 = 12$，上行 4，$G_y = 8$。$|G| = \sqrt{128} \approx 11.3$，方向 45°。和动画里的数一样吗？

再看一个平坦的块：9 个像素都是 80。左右两列加权都是 320，$G_x = 0$；上下也一样，$G_y = 0$。**平坦处梯度为 0**，这就是 Sobel 核权重加起来等于 0 的意义。

## 4. 数学原理

### 梯度：亮度变化最快的方向

把图像看成一个二元函数 $I(x, y)$。它的梯度是两个偏导数组成的向量：

```math
\nabla I = \left( \frac{\partial I}{\partial x},\ \frac{\partial I}{\partial y} \right) = (G_x,\ G_y)
```

- **幅值**（magnitude）：$|G| = \sqrt{G_x^2 + G_y^2}$，表示变化有多猛；
- **方向**（direction）：$\theta = \operatorname{atan2}(G_y, G_x)$，表示往哪边变亮最快，**和边缘垂直**。

老硬件上开根号太贵，常用 $|G| \approx |G_x| + |G_y|$ 近似（会偏大一点，最多大 41%）。

### 差分：用相邻像素近似导数

图像是离散的，没法真求导，只能用"差"代替。最自然的是**中心差分**：

```math
\frac{\partial I}{\partial x} \approx \frac{I(x+1, y) - I(x-1, y)}{2}
```

写成卷积核就是一行 $\begin{bmatrix}-1 & 0 & 1\end{bmatrix}$（那个 1/2 先不管，只影响比例）。

### Sobel = 求导 × 平滑

只用一行做差分，对噪声太敏感。Sobel 的聪明之处：**沿求导方向做差分，沿垂直方向做平滑**。竖着用 $\begin{bmatrix}1&2&1\end{bmatrix}$ 加权平均（中间那行最重要），横着做差分：

```math
K_x = \begin{bmatrix} 1 \\ 2 \\ 1 \end{bmatrix} \begin{bmatrix} -1 & 0 & 1 \end{bmatrix} = \begin{bmatrix} -1&0&1 \\ -2&0&2 \\ -1&0&1 \end{bmatrix}
```

```math
K_y = \begin{bmatrix} -1 \\ 0 \\ 1 \end{bmatrix} \begin{bmatrix} 1 & 2 & 1 \end{bmatrix} = \begin{bmatrix} -1&-2&-1 \\ 0&0&0 \\ 1&2&1 \end{bmatrix}
```

这有两个好处：

- **抗噪**：$\begin{bmatrix}1&2&1\end{bmatrix}$ 是最小的"高斯"核，先把垂直方向的噪声平均掉；
- **可分离**：一个 3×3 卷积可以拆成"先竖着卷一列、再横着卷一行"，计算量从 9 次乘法降到 6 次（核越大越划算）。

如果要得到真实的斜率（每像素亮度变化多少），把结果除以 8：平滑部分权重和是 4，差分跨了 2 个像素。

### 从梯度到边缘

Sobel 只给出"每个像素的梯度"，要变成一条条细边，还要：

```steps
- **阈值**：$|G|$ 大于某个值才算边缘点。阈值太低噪声全进来，太高弱边丢掉。
- **非极大值抑制**：沿梯度方向看，只保留比前后邻居都大的那个点，把粗边削成 1 像素宽。
- **双阈值 + 连接**：强边一定保留，弱边只有和强边连着才保留。这三步加上 Sobel，就是 **Canny 边缘检测**。
```

> [!TIP] 更准的近亲：Scharr
> Sobel 在斜方向上角度误差稍大。OpenCV 里的 Scharr 核 $\begin{bmatrix}-3&0&3\\-10&0&10\\-3&0&3\end{bmatrix}$ 旋转对称性更好，需要精确方向角时用它（`cv2.Scharr`，或 `cv2.Sobel(..., ksize=-1)`）。

## 5. 代码实现

### 纯 Python：一个 3×3 块

```python
import math

Kx = [[-1, 0, 1], [-2, 0, 2], [-1, 0, 1]]   # 右减左
Ky = [[-1, -2, -1], [0, 0, 0], [1, 2, 1]]   # 下减上

def sobel_at(patch):
    """patch: 3×3 像素块，返回 Gx, Gy, 幅值, 方向(度)"""
    gx = gy = 0
    for m in range(3):
        for n in range(3):
            gx += patch[m][n] * Kx[m][n]     # 对应相乘再累加（就是卷积）
            gy += patch[m][n] * Ky[m][n]
    mag = math.hypot(gx, gy)                 # sqrt(gx² + gy²)
    ang = math.degrees(math.atan2(gy, gx))   # 指向变亮的方向
    return gx, gy, mag, ang

I = [[50, 50, 150], [50, 100, 200], [100, 200, 200]]
gx, gy, mag, ang = sobel_at(I)
print(gx, gy, round(mag, 1), round(ang, 1))   # 500 400 640.3 38.7
```

### NumPy：整张图

```python
import numpy as np

def sobel(img):
    img = np.pad(img.astype(float), 1, mode='edge')    # 四周复制边缘补一圈，输出和输入一样大
    H, W = img.shape[0] - 2, img.shape[1] - 2
    gx = np.zeros((H, W)); gy = np.zeros((H, W))
    Kx = np.array([[-1, 0, 1], [-2, 0, 2], [-1, 0, 1]])
    Ky = Kx.T                                          # Ky 正好是 Kx 的转置
    for i in range(H):
        for j in range(W):
            win = img[i:i+3, j:j+3]
            gx[i, j] = np.sum(win * Kx)
            gy[i, j] = np.sum(win * Ky)
    return gx, gy, np.hypot(gx, gy), np.degrees(np.arctan2(gy, gx))

# 动画里的 7×7 图：中间 3×3 是 9，其余是 1
img = np.ones((7, 7)); img[2:5, 2:5] = 9
gx, gy, mag, ang = sobel(img)
print(mag[1:6, 1:6].round(1))   # 中间 5×5 和动画的 |G| 图一致：左上角 11.3，正中心 0.0
```

### 实际项目里：OpenCV

```python
import cv2, numpy as np

img = cv2.imread('pallet.jpg', cv2.IMREAD_GRAYSCALE)
img = cv2.GaussianBlur(img, (5, 5), 1.0)               # 先去噪，否则噪点全成了"边"

gx = cv2.Sobel(img, cv2.CV_64F, 1, 0, ksize=3)         # dx=1：对 x 求导
gy = cv2.Sobel(img, cv2.CV_64F, 0, 1, ksize=3)         # dy=1：对 y 求导
mag, ang = cv2.cartToPolar(gx, gy, angleInDegrees=True) # 幅值和方向一次算出

edges = (mag > 100).astype(np.uint8) * 255             # 简单阈值
canny = cv2.Canny(img, 50, 150)                        # 一步到位的 Canny（内部就用 Sobel）
```

> [!NOTE] 一个常见坑
> 输出类型一定要用 `cv2.CV_64F` 或 `cv2.CV_16S`。如果写 `cv2.CV_8U`（无符号 0~255），负的梯度会被截成 0，亮方块右边框、下边框就"消失"了。要显示时再用 `cv2.convertScaleAbs` 取绝对值转回 8 位。

## 6. 小结与练习

| 方法 | 核 | 特点 |
|---|---|---|
| 简单差分 | [−1, 0, 1] | 最简单，对噪声敏感 |
| Prewitt | 平滑部分用 [1, 1, 1] | 抗噪一般 |
| **Sobel** | 平滑部分用 [1, 2, 1] | 求导 + 高斯式平滑，最常用 |
| Scharr | [3, 10, 3] | 方向更准 |
| 拉普拉斯 | 二阶导，中间 −4 | 不分方向，对噪声更敏感 |

- Sobel = 两个卷积核：$K_x$ 量左右变化，$K_y$ 量上下变化，权重和都为 0（平坦处输出 0）。
- 强度 $\sqrt{G_x^2 + G_y^2}$ 决定"是不是边"，方向 $\operatorname{atan2}(G_y, G_x)$ 指向变亮一侧、和边缘垂直。
- $K_x = \begin{bmatrix}1&2&1\end{bmatrix}^{\mathrm{T}}\begin{bmatrix}-1&0&1\end{bmatrix}$：一个方向求导、另一个方向平滑，所以比单纯差分抗噪。

**练习**

- [ ] 动画里位置 (0,1) 的窗口是 $\begin{bmatrix}1&1&1\\1&1&1\\1&9&9\end{bmatrix}$，算 $G_x$、$G_y$、强度和方向（答案：$G_x = 8$，$G_y = 24$，强度 $\sqrt{640} \approx 25.3$，方向 ≈ 72°）。
- [ ] 把手算例子的 3×3 块整体加 30（每个像素都更亮），梯度会变吗？（答案：不变，权重和为 0，整体加常数被抵消）
- [ ] 把手算块左右翻转（左列变右列），$G_x$、$G_y$、方向各变成多少？（答案：$G_x = -500$，$G_y = 400$ 不变，方向 ≈ 141.3°，指向左下）
- [ ] 接着学：[卷积](#/a/conv) → [高斯滤波](#/a/gauss) → [霍夫直线变换](#/a/hough)
