export type VisualStyle = { name: string; category: string; description: string; thumbnail: number };
const presets: [string,string,string][] = [
  ["古风写实","写实","中国古代服饰与建筑，真人摄影质感，自然皮肤纹理，柔和电影光影"],
  ["现代写实","写实","现代生活场景，真实人物摄影，自然肤质，写实比例与自然采光"],
  ["年代写实","写实","二十世纪年代生活，复古服装与道具，纪实摄影，朴素质感"],
  ["邵氏武侠","国风","经典武侠电影视觉，古典武馆与山林，硬朗侧光，胶片颗粒，戏剧化构图"],
  ["经典日漫","动漫","经典日本二维动画，精细线稿，赛璐璐上色，细腻表情与手绘背景"],
  ["三渲二现代","动漫","现代题材三维渲染转二维，立体体积，明确轮廓，赛璐璐色块"],
  ["三渲二古代","动漫","古代服装与场景，三维转二维动画质感，清晰轮廓，立体光影"],
  ["暗黑漫画","动漫","暗黑叙事漫画，凌厉线条，低饱和冷色，浓重阴影，高反差戏剧光"],
  ["现代言情","动漫","现代言情插画，柔和暖光，精致人物，细腻情绪，浪漫城市氛围"],
  ["韩系都市","动漫","韩系都市条漫，利落线条，时尚服装，清爽平涂，成熟人物比例"],
  ["热血国风","国风","热血国风动画，刚劲线条，东方服饰，力量感姿态，浓烈光影"],
  ["游戏CG","3D","高品质游戏CG，精细材质，真实体积光，史诗级环境与电影构图"],
  ["3D国漫","3D","三维国漫，东方角色面部与服饰，精细头发，柔和立体光照"],
  ["怀旧游戏","动漫","复古横版游戏像素美术，低分辨率像素块，明亮配色，清晰剪影"],
  ["方块世界","3D","体素方块世界，方块化人物与建筑，低多边形几何，清晰日光"],
  ["蜡笔画","手绘","儿童蜡笔绘画，粗糙彩色笔触，纸张纹理，温暖童趣构图"],
  ["华丽古风","国风","华丽古风人物插画，繁复传统服饰，精细纹样，典雅配色与金色点缀"],
  ["3D手办","3D","精致三维手办，圆润角色，树脂材质，微缩布景，柔和摄影棚灯光"],
  ["积木风格","3D","彩色拼装积木构成的角色和环境，塑料质感，可见积木连接结构"],
  ["微缩动画","3D","微缩定格动画，小型手工场景，浅景深，精致材质，移轴摄影"],
  ["恐怖动漫","动漫","悬疑恐怖动漫，阴森环境，压迫构图，冷色与暗红点缀，避免血腥"],
  ["印象派","手绘","印象派绘画，松散可见笔触，丰富自然光色，柔和轮廓"],
  ["老照片","写实","历史老照片，黑白或棕褐色，银盐颗粒，旧相纸质感，纪实构图"],
  ["复古港风","写实","复古香港电影摄影，霓虹街景，浓郁胶片色彩，生活化人物与环境"],
  ["胶片相机","写实","模拟胶片摄影，自然曝光，细微颗粒，柔和高光，真实生活瞬间"],
  ["哥特风格","写实","哥特式建筑与服饰，暗调古典审美，烛光，尖拱与深色细节"],
  ["清新日漫","动漫","清新日系动画，明亮自然色，清透天空，轻盈线稿，温暖生活感"],
  ["像素风","动漫","精细像素插画，明确像素网格，受限色板，轮廓清楚，像素光影"],
  ["国漫","动漫","现代中国二维动画，东方人物审美，简洁线条与色块，生动表情"],
  ["中式绘本","国风","中式故事绘本，传统构图，温暖手绘，雅致色彩，纸张肌理"],
  ["水墨风","国风","中国水墨画，宣纸渗化，墨色浓淡层次，简练笔法与留白"],
  ["扁平线条","手绘","扁平矢量插画，简洁线条，纯色块，几何形体，干净背景"],
  ["暗黑写实","写实","暗调写实电影摄影，真实材质，深色背景，高反差侧光，压迫与紧迫感"],
  ["未来科幻","科幻","未来科幻视觉，精密科技设备，冷色金属，体积光，电影级环境"],
  ["华丽暗黑","动漫","华丽暗黑幻想插画，精致繁复服饰，深色与银色，神秘光辉"],
  ["绘本手稿风","手绘","手绘故事书草稿，松弛铅笔线条，轻水彩上色，温暖纸感"],
  ["复古美漫","动漫","复古美国漫画，粗黑轮廓，网点印刷，强烈色块，戏剧化光影"],
  ["简笔线条画","手绘","简洁黑白线条画，干净白底，少量有表现力的轮廓线，易读视觉隐喻"],
  ["工笔画","国风","中国工笔画，细致勾线，层层设色，典雅人物与花鸟环境"],
  ["治愈日漫","动漫","治愈系日常动画，柔软自然光，清新低饱和色，亲切人物与生活细节"],
  ["写实电影","写实","明亮自然的真人电影剧照，真实皮肤与环境纹理，自然日光，温暖中性色彩，清楚柔和的面部细节与电影景深；不使用恐怖、阴森、鬼魅或惊悚造型"],
  ["仙侠古风","国风","东方仙侠幻想，飘逸传统服饰，云海仙山，灵气光效，精致写实插画"],
  ["卡通","3D","亲切三维卡通，夸张但协调的比例，圆润造型，明亮色彩与柔和灯光"],
  ["复古日漫","动漫","上世纪日式动画，手绘赛璐璐，复古色板，细微胶片颗粒"],
  ["赛博朋克","科幻","赛博朋克城市，霓虹与雨夜，精密机械细节，高反差冷暖色彩"],
  ["油画风","手绘","传统油画，厚涂笔触，丰富颜料肌理，经典明暗关系，绘画性边缘"],
  ["黏土风","3D","手工黏土定格动画，圆润角色，可见指痕，微缩环境，温暖布光"],
];
export const visualStyles: VisualStyle[] = presets.map(([name,category,description],thumbnail)=>({name,category,description,thumbnail}));
/** thumbnail -1: no reference image exists, the picker shows a text placeholder instead of a misleading crop. */
export const legacyStyles: VisualStyle[] = [
  {name:"超现实主义叙事插画",category:"原有画风",description:"超现实主义叙事插画，真实物件构成不寻常的象征场景，连贯视觉隐喻",thumbnail:-1},
  {name:"复古纸张拼贴",category:"原有画风",description:"编辑式复古纸张拼贴，剪纸边缘，网点印刷，旧纸纹理与层次构图",thumbnail:-1},
  {name:"黑白版画与红色点缀",category:"原有画风",description:"黑白木刻版画，粗粝刻线，强烈黑白对比，仅少量红色点缀",thumbnail:-1},
];
export const allVisualStyles=[...visualStyles,...legacyStyles];
export function normalizeVisualStyle(name: unknown): string {
  return typeof name!=="string"||!name.trim()||name==="暗色电影感概念插画"?"写实电影":name;
}

/**
 * How a style is lit and what it must avoid. Generic "cinematic lighting / high saturation" wording only
 * suits photographic styles; for ink, line, flat or pixel styles it fights the style and makes output drift.
 */
type StyleRule = { lighting: string; avoid: string };
const kindRules: Record<"photo" | "cinema" | "render" | "art", StyleRule> = {
  photo: { lighting: "真实摄影布光，主体清晰锐利，层次分明", avoid: "插画感、动漫感、塑料皮肤、过度磨皮、畸形手指" },
  cinema: { lighting: "电影级光影，主体清晰锐利，层次分明", avoid: "插画感、廉价特效感、塑料皮肤、畸形手指" },
  render: { lighting: "立体柔和的三维光照，材质清晰，主体突出", avoid: "平面插画、真人照片质感、低模粗糙、材质糊成一片" },
  art: { lighting: "构图清晰，主体突出，光影和色彩完全遵循该画风", avoid: "真人照片质感、三维渲染感、写实皮肤纹理" },
};
const kindOf = (style: VisualStyle) => style.category === "写实" ? "photo" : style.category === "科幻" ? "cinema" : style.category === "3D" ? "render" : "art";
const overrides: Record<string, Partial<StyleRule>> = {
  邵氏武侠: { lighting: kindRules.cinema.lighting, avoid: kindRules.cinema.avoid },
  写实电影: { lighting: "明亮自然的电影光，主体清晰，层次分明" },
  暗黑写实: { lighting: "低调高反差侧光，主体清晰，暗部保留细节" },
  老照片: { lighting: "纪实自然光，保持黑白或棕褐色调", avoid: "鲜艳色彩、现代元素、数码锐化感、插画感" },
  胶片相机: { avoid: "数码过度锐化、高饱和滤镜、插画感、塑料皮肤" },
  水墨风: { lighting: "以墨色浓淡表现明暗，大面积留白", avoid: "鲜艳饱和色、厚重阴影、三维质感、照片质感" },
  工笔画: { lighting: "平光设色，以线条和色层表现层次", avoid: "强烈投影、三维质感、照片质感" },
  简笔线条画: { lighting: "干净白底，只用线条表现形体", avoid: "复杂背景、渐变阴影、大面积上色、照片质感" },
  扁平线条: { lighting: "平涂纯色块，无写实光影", avoid: "写实光影、渐变、复杂纹理、照片质感" },
  像素风: { lighting: "受限色板内的像素明暗", avoid: "平滑渐变、模糊抗锯齿、写实细节、照片质感" },
  怀旧游戏: { lighting: "受限色板内的像素明暗", avoid: "平滑渐变、模糊抗锯齿、写实细节、照片质感" },
  治愈日漫: { lighting: "柔软自然光，低饱和清新色调", avoid: "高饱和、强对比、阴森氛围、照片质感" },
  恐怖动漫: { avoid: "血腥、断肢、过度恐怖的特写、照片质感" },
  黑白版画与红色点缀: { lighting: "纯黑白刻线表现明暗，只有少量红色", avoid: "其他颜色、渐变、照片质感" },
};

/** Style text sent to the storyboard and image models: look, lighting and what to avoid. */
export function styleBrief(name: unknown) {
  const normalized = normalizeVisualStyle(name);
  const style = allVisualStyles.find(s => s.name === normalized);
  if (!style) return { description: normalized.slice(0, 500), lighting: kindRules.art.lighting, avoid: "" };
  return { description: style.description, ...kindRules[kindOf(style)], ...overrides[style.name] };
}
