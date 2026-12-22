// Positions measured from STEP connector geometry; function mapping confirmed by user.
window.HUB_CAD_PORTS=[
  {
    "id": "U24",
    "label": "USB 2",
    "short": "USB 2",
    "icon": "usb",
    "controlId": "usb2",
    "page": "usb",
    "physical": "USB-A / USB 3.0",
    get functionName(){return tr("cadports.downstreamUsb2");},
    get description(){return tr("cadports.independentPowerControlWithVoltageCurrentAndPowerMonitoring");},
    "confirmed": true,
    "meshIds": [
      4
    ],
    "anchor": [
      -24.887,
      -35.050999999999995,
      -5.839
    ],
    "normal": [
      0,
      1,
      0
    ],
    "sourceName": "U24~USB-TH_USB3.0-A~USB-TH_USB3.0-A~efbw"
  },
  {
    "id": "U25",
    "label": "USB 3",
    "short": "USB 3",
    "icon": "usb",
    "controlId": "usb3",
    "page": "usb",
    "physical": "USB-A / USB 3.0",
    get functionName(){return tr("cadports.downstreamUsb3");},
    get description(){return tr("cadports.independentPowerControlWithVoltageCurrentAndPowerMonitoring");},
    "confirmed": true,
    "meshIds": [
      3
    ],
    "anchor": [
      0.113,
      -35.050999999999995,
      -5.839
    ],
    "normal": [
      0,
      1,
      0
    ],
    "sourceName": "U25~USB-TH_USB3.0-A~USB-TH_USB3.0-A~DaJV"
  },
  {
    "id": "U23",
    "label": "USB 4",
    "short": "USB 4",
    "icon": "usb",
    "controlId": "usb4",
    "page": "usb",
    "physical": "USB-A / USB 3.0",
    get functionName(){return tr("cadports.downstreamUsb4");},
    get description(){return tr("cadports.independentPowerControlWithVoltageCurrentAndPowerMonitoring");},
    "confirmed": true,
    "meshIds": [
      5
    ],
    "anchor": [
      25.113,
      -35.050999999999995,
      -5.839
    ],
    "normal": [
      0,
      1,
      0
    ],
    "sourceName": "U23~USB-TH_USB3.0-A~USB-TH_USB3.0-A~2Deo"
  },
  {
    "id": "CN1",
    get label(){return tr("cadports.magnetic1");},
    get short(){return tr("cadports.magnetic1");},
    "icon": "magnetic",
    "controlId": "mag0",
    "page": "magnetic",
    get physical(){return tr("cadports.5PinMagneticConnector");},
    get functionName(){return tr("cadports.magneticPowerChannel1");},
    get description(){return tr("cadports.cn1IndependentlyControlsMagneticPowerOutput1");},
    "confirmed": true,
    "meshIds": [
      2
    ],
    "anchor": [
      0.113,
      -87.449,
      -8.081
    ],
    "normal": [
      0,
      -1,
      0
    ],
    "sourceName": "CN1~CONN-TH_PR5L4015-5P-C-F~CONN-TH_PR5L4015-5P-C-F~8pMz"
  },
  {
    "id": "CN2",
    get label(){return tr("cadports.magnetic2");},
    get short(){return tr("cadports.magnetic2");},
    "icon": "magnetic",
    "controlId": "mag1",
    "page": "magnetic",
    get physical(){return tr("cadports.5PinMagneticConnector");},
    get functionName(){return tr("cadports.magneticPowerChannel2");},
    get description(){return tr("cadports.cn2IndependentlyControlsMagneticPowerOutput2");},
    "confirmed": true,
    "meshIds": [
      0
    ],
    "anchor": [
      30.113,
      -87.449,
      -8.081
    ],
    "normal": [
      0,
      -1,
      0
    ],
    "sourceName": "CN3~CONN-TH_PR5L4015-5P-C-F~CONN-TH_PR5L4015-5P-C-F~6Ftv"
  },
  {
    "id": "CN3",
    get label(){return tr("cadports.magnetic3");},
    get short(){return tr("cadports.magnetic3");},
    "icon": "magnetic",
    "controlId": "mag2",
    "page": "magnetic",
    get physical(){return tr("cadports.5PinMagneticConnector");},
    get functionName(){return tr("cadports.magneticPowerChannel3");},
    get description(){return tr("cadports.cn3IndependentlyControlsMagneticPowerOutput3");},
    "confirmed": true,
    "meshIds": [
      1
    ],
    "anchor": [
      -29.887,
      -87.449,
      -8.081
    ],
    "normal": [
      0,
      -1,
      0
    ],
    "sourceName": "CN2~CONN-TH_PR5L4015-5P-C-F~CONN-TH_PR5L4015-5P-C-F~734a"
  },
  {
    "id": "U27",
    get label(){return tr("cadports.extensionPort");},
    get short(){return tr("cadports.extensionPort");},
    "icon": "gpio",
    "controlId": "gpio",
    "page": "gpio",
    get physical(){return tr("cadports.20PinFemaleHeader210");},
    "functionName": "GPIO / UART / I2C",
    get description(){return tr("cadports.20PinExtensionPortForGpioUartAndI2c");},
    "confirmed": true,
    "meshIds": [
      8
    ],
    "anchor": [
      -50.107,
      -60.251,
      -7.581
    ],
    "normal": [
      -1,
      0,
      0
    ],
    "sourceName": "U27~HDR-TH_20P-P2.54-H-F-R2-C10-W8.5~HDR-TH_20P-P2.54-H-F-R2-C10-W8.5~Rymg"
  },
  {
    "id": "USB1",
    get label(){return tr("cadports.computerLink");},
    get short(){return tr("cadports.computerLink");},
    "icon": "usb",
    "controlId": "upstream",
    "physical": "USB Type-C",
    get functionName(){return tr("cadports.hubUpstreamConnectionToComputer");},
    get description(){return tr("cadports.allHubConnectionsReachTheComputerThroughThisUpstream");},
    "confirmed": true,
    "meshIds": [
      7
    ],
    "anchor": [
      50.801,
      -50.251,
      -8.451
    ],
    "normal": [
      1,
      0,
      0
    ],
    "sourceName": "USB1~TYPE-C-SMD_TYPE-C-24P-QCHT~TYPE-C-SMD_TYPE-C-24P-QCHT~lFsg"
  },
  {
    "id": "USB2",
    get label(){return tr("cadports.pdPower");},
    get short(){return tr("cadports.pdPower");},
    "icon": "power",
    get physical(){return tr("cadports.usbTypeCPdInput");},
    get functionName(){return tr("cadports.pdPowerInput");},
    get description(){return tr("cadports.usbTypeCPdInputSuppliesPowerToThe");},
    "confirmed": true,
    "meshIds": [
      6
    ],
    "anchor": [
      50.803000000000004,
      -70.251,
      -8.401
    ],
    "normal": [
      1,
      0,
      0
    ],
    "sourceName": "USB2~USB-C-SMD_TYPE-C-16PIN-2MD-073~USB-C-SMD_TYPE-C-6PIN-2MD-073~z0hQ"
  }
];
// The product labels follow back-view physical order; CAD references CN2/CN3
// use the opposite numbering, so their geometry is assigned above by position.
const magneticPorts = ['CN3', 'CN1', 'CN2'].map(id => window.HUB_CAD_PORTS.find(port => port.id === id));
window.HUB_CAD_PORTS.splice(window.HUB_CAD_PORTS.findIndex(port => port.id === 'CN1'), magneticPorts.length, ...magneticPorts);
window.HUB_CAD_VIEW={
  "upAxis": "Z",
  "yawOffset": 180,
  "bounds": {
    "min": [
      -52.147806643428325,
      -87.24904621852903,
      -16.100334509312532
    ],
    "max": [
      52.35846522187342,
      -32.750917971396376,
      2.4003345093139967
    ],
    "center": [
      0.10532928922254925,
      -59.999982094962704,
      -6.849999999999268
    ],
    "size": [
      104.50627186530176,
      54.498128247132655,
      18.500669018626528
    ]
  },
  "visibleMeshIds": [
    0,
    1,
    2,
    3,
    4,
    5,
    6,
    7,
    8,
    9,
    315
  ],
  "sourceBranch": "Document 03 + COMPOUND casing",
  "sourceFile": "0831-01.stp"
};
