/** A town that each line really passes: it decides to which side the line bends. Latitude, longitude. */
export const VIA = {
  "changchun-shenyang": [43.17, 124.35], "shenyang-dalian": [40.4, 122.35], "shenyang-beijing": [41.57, 120.45], "shenyang-tianjin": [39.93, 119.6],
  "beijing-hohhot": [40.81, 114.88], "beijing-shijiazhuang": [38.87, 115.47], "tianjin-jinan": [37.43, 116.36],
  "shijiazhuang-taiyuan": [37.86, 113.58], "shijiazhuang-zhengzhou": [36.61, 114.54], "shijiazhuang-jinan": [37.43, 116.36],
  "taiyuan-hohhot": [40.09, 113.3], "taiyuan-xian": [36.08, 111.52],
  "jinan-qingdao": [36.7, 119.16], "jinan-zhengzhou": [35.76, 115.03], "jinan-nanjing": [34.26, 117.2],
  "zhengzhou-xian": [34.62, 112.45], "zhengzhou-wuhan": [32.15, 114.09],
  "wuhan-hefei": [31.74, 116.5], "wuhan-changsha": [29.36, 113.13], "wuhan-nanchang": [29.7, 116.0], "wuhan-chongqing": [30.69, 111.29], "nanchang-changsha": [27.62, 113.85],
  "xian-lanzhou": [34.36, 107.24], "xian-yinchuan": [35.71, 107.64], "xian-chengdu": [33.07, 107.02], "hohhot-yinchuan": [40.66, 109.84], "yinchuan-lanzhou": [37.5, 105.19],
  "lanzhou-xining": [36.5, 102.1], "lanzhou-chengdu": [32.44, 105.84], "xining-urumqi": [39.73, 98.5], "xining-lhasa": [36.4, 94.9],
  "nanjing-shanghai": [31.8, 119.95], "nanjing-hangzhou": [31.36, 119.8], "shanghai-hangzhou": [30.75, 120.75],
  "hangzhou-nanchang": [28.45, 117.94], "hangzhou-fuzhou": [28.0, 120.7], "nanchang-fuzhou": [26.26, 117.64], "fuzhou-xiamen": [24.87, 118.68],
  "xiamen-shenzhen": [23.35, 116.68], "nanchang-shenzhen": [25.83, 114.93], "changsha-guangzhou": [26.89, 112.57],
  "guangzhou-nanning": [23.48, 111.28], "guangzhou-guiyang": [25.27, 110.29], "guangzhou-haikou": [21.66, 110.92],
  "changsha-guiyang": [27.55, 109.98], "nanning-guiyang": [24.7, 108.06], "nanning-kunming": [23.9, 106.62], "guiyang-kunming": [25.7, 104.5],
  "guiyang-chongqing": [27.7, 106.93], "guiyang-chengdu": [28.77, 104.62], "chengdu-chongqing": [29.58, 105.06],
};

/** Width of each name in the display font (Barlow Semi Condensed 600), in font sizes; the longer of the two languages. */
export const NAME_WIDTHS = {
  harbin: 2.61, changchun: 4.44, shenyang: 3.86, dalian: 2.45, beijing: 2.71, tianjin: 2.68, shijiazhuang: 5.03, taiyuan: 3.1, hohhot: 2.84, jinan: 2.21, qingdao: 3.21,
  zhengzhou: 4.32, xian: 1.88, lanzhou: 3.35, xining: 2.48, yinchuan: 3.68, urumqi: 2.88, lhasa: 2.39, nanjing: 3.01, shanghai: 3.67, hangzhou: 3.9, hefei: 2.07, wuhan: 2.71,
  nanchang: 3.99, changsha: 3.9, fuzhou: 2.84, xiamen: 2.98, guangzhou: 4.37, shenzhen: 3.86, hongkong: 4.24, haikou: 2.7, nanning: 3.27, guiyang: 3.15, kunming: 3.5, chengdu: 3.48, chongqing: 4.22,
};
