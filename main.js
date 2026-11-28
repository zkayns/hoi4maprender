let stateCount=0;
let provinceOwnershipMap=new Map();
let stateOwnershipMap=new Map();
let provinceColorMap=new Map();
let countryLocMap=new Map();
let countryColorsMap=new Map();
let mapWidth=0;
let mapHeight=0;
let mapCanvas=document.getElementById("mapCanvas");
let mapCtx=mapCanvas.getContext("2d");
mapCtx.imageSmoothingEnabled=false;
let directorySelect=document.getElementById("directorySelect");
directorySelect.addEventListener("click", async(e)=>{
    let rootDir=await showDirectoryPicker();
    await loadStates(await traverse(rootDir, "history/states"));
    await loadCountryLoc(await traverse(rootDir, "localisation/english/countries_l_english.yml"));
    await loadColorsTxt(await traverse(rootDir, "common/countries/colors.txt"));
    await loadCommonColors(await traverse(rootDir, "common/countries"));
    await loadProvincesImg(await traverse(rootDir, "map/provinces.bmp"));
    await loadDefinitions(await traverse(rootDir, "map/definition.csv"));
    drawMapCanvas();
});
async function loadProvincesImg(handle) {
    console.log("Loading provinces.bmp");
    let file=await handle.getFile();
    let buffer=await file.arrayBuffer();
    let array=new Uint8Array(buffer);
    let view=new DataView(buffer);
    mapWidth=view.getInt32(18, true);
    mapHeight=view.getInt32(22, true);
    provincesBitmap=_.chunk(_.chunk(array.slice(54).toReversed(), mapWidth*3).map((i)=>i.toReversed()).flat(1), 3).map((i)=>[...i.toReversed(), 255]);
    console.log("Finished loading provinces.bmp");
};
async function loadStates(handle) {
    console.log("Loading states");
    stateCount=0;
    provinceOwnershipMap=new Map();
    stateOwnershipMap=new Map();
    let parser=await jomini.Jomini.initialize();
    for await (const [filename, h] of handle.entries()) {
        let file=await h.getFile();
        let array=new Uint8Array(await file.arrayBuffer());
        let state=parser.parseText(array).state;
        if (!state) continue;
        if (state.provinces) state.provinces.forEach((p)=>provinceOwnershipMap.set(String(p), String(state.id)));
        if (state.history.owner) stateOwnershipMap.set(String(state.id), state.history.owner);
        stateCount++;
    };
    console.log("Finished loading states");
};
async function loadCountryLoc(handle) {
    console.log("Loading country localisation");
    countryLocMap=new Map();
    let file=await handle.getFile();
    let text=await file.text();
    let loc=YAML.eval(text)["l_english"];
    _.toPairs(loc).forEach((i)=>{
        if (i[0].length==7&&i[0].slice(-4)=="_DEF") countryLocMap.set(i[0].slice(0, 3), i[1]);
    });
    console.log("Finished loading country localisation");
};
async function loadColorsTxt(handle) {
    console.log("Loading colors.txt");
    countryColorsMap=new Map();
    let file=await handle.getFile();
    let array=new Uint8Array(await file.arrayBuffer());
    let parser=await jomini.Jomini.initialize();
    _.toPairs(parser.parseText(array)).forEach((i)=>countryColorsMap.set(i[0], i[1].color));
    console.log("Finished loading colors.txt");
};
async function loadCommonColors(handle) {
    console.log("Loading common colors");
    let parser=await jomini.Jomini.initialize();
    let files=(await Array.fromAsync(handle.entries())).filter((i)=>i[0]!="cosmetic.txt"&&i[0]!="colors.txt");
    let v=[...countryLocMap.values()];
    let k=[...countryLocMap.keys()];
    for (let i of files) {
        let vi=v.indexOf(i[0].split(".txt")[0]);
        if (k[vi]) {
            if (countryColorsMap.has(k[vi])) continue;
            let file=await i[1].getFile();
            let array=new Uint8Array(await file.arrayBuffer());
            countryColorsMap.set(k[vi], parser.parseText(array).color);
        };
    };
    console.log("Finished loading common colors");
};
async function loadDefinitions(handle) {
    console.log("Loading definition.csv");
    provinceColorMap=new Map();
    let file=await handle.getFile();
    let text=await file.text();
    for (let i of text.split("\n").map((i)=>i.split(";"))) provinceColorMap.set(`${i[1]};${i[2]};${i[3]}`, i[0]);
    console.log("Finished loading definition.csv");
};
async function traverse(root, path) {
    let p=path.split("/");
    let c=root;
    for (let i in p) {
        if (!p[i].includes(".")) c=await c.getDirectoryHandle(p[i]);
        else {
            c=await c.getFileHandle(p[i]);
            break;
        };
    };
    return c;
};
function drawMapCanvas() {
    console.log("Drawing map canvas");
    mapCanvas.width=mapWidth;
    mapCanvas.height=mapHeight;
    mapCtx.clearRect(0, 0, mapCanvas.width, mapCanvas.height);
    let newPixels=new Array();
    for (let p of provincesBitmap) {
        let c=countryColorsMap.get(stateOwnershipMap.get(provinceOwnershipMap.get(provinceColorMap.get(p.slice(0, 3).join(";")))));
        if (!c) {
            newPixels.push(0, 0, 0, 255);
            continue;
        };
        if ("HSV" in c) c=chroma.hsv(c.HSV).rgb();
        else if ("hsv" in c) c=chroma.hsv(c.hsv).rgb();
        else if ("rgb" in c) c=c.rgb;
        newPixels.push(...c, 0xff);
    };
    mapCtx.clearRect(0, 0, mapCanvas.width, mapCanvas.height);
    mapCtx.putImageData(new ImageData(new Uint8ClampedArray(newPixels), mapCanvas.width, mapCanvas.height), 0, 0);
    console.log("Finished drawing map canvas");
};
