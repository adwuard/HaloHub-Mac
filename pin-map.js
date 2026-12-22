// Pin definitions read from the GPIO pin diagram in the user's existing UsbI2cStudio.exe.
// Physical orientation of P1 on the STEP model is not inferred from the CAD shape.
// Numbering is product-wide 0-based (P0-P19), so a digital pin's label matches its GPIO
// index (P2 = GPIO2). The legacy diagram of the old PC tool numbered the same pin P3.
window.HUB_PIN_MAP = {
  connector:'U27', get reference(){return tr("pinmap.gpioPinDiagramFromTheLegacyApplication");}, get layout(){return tr("pinmap.oddPinsP1P19OnTopEvenPinsP0");},
  cadLayout:{anchorReference:'gridCenter',columnAxis:[0,1,0],rowAxis:[0,0,-1],columnPitch:2.54,rowPitch:2.54,columns:10},
  uart3AliasConfirmed:false,
  pins:[
    {n:0,signal:'GPIO0',function:'Digital GPIO',kind:'gpio',gpio:0},
    {n:1,signal:'GPIO1',function:'Digital GPIO',kind:'gpio',gpio:1},
    {n:2,signal:'GPIO2',function:'Digital GPIO',kind:'gpio',gpio:2},
    {n:3,signal:'GPIO3',function:'Digital GPIO',kind:'gpio',gpio:3},
    {n:4,signal:'GPIO4',function:'Digital GPIO',kind:'gpio',gpio:4},
    {n:5,signal:'GPIO5',function:'Digital GPIO',kind:'gpio',gpio:5},
    {n:6,signal:'GPIO6',function:'Digital GPIO',kind:'gpio',gpio:6},
    {n:7,signal:'GPIO7',function:'Digital GPIO',kind:'gpio',gpio:7},
    {n:8,signal:'UART4_TXD',function:'UART4',kind:'uart',group:'UART4',direction:'TX'},
    {n:9,signal:'UART4_RXD',function:'UART4',kind:'uart',group:'UART4',direction:'RX'},
    {n:10,signal:'UART6_TXD',function:'UART6',kind:'uart',group:'UART6',direction:'TX'},
    {n:11,signal:'UART6_RXD',function:'UART6',kind:'uart',group:'UART6',direction:'RX'},
    {n:12,signal:'I2C0_SCL',function:'I2C0',kind:'i2c',group:'I2C0',direction:'SCL'},
    {n:13,signal:'I2C0_SDA',function:'I2C0',kind:'i2c',group:'I2C0',direction:'SDA'},
    {n:14,signal:'I2C1_SCL',function:'I2C1',kind:'i2c',group:'I2C1',direction:'SCL'},
    {n:15,signal:'I2C1_SDA',function:'I2C1',kind:'i2c',group:'I2C1',direction:'SDA'},
    {n:16,signal:'GND',function:'Ground',kind:'ground'},
    {n:17,signal:'VADJ_OUT',get function(){return tr("common.adjustablePowerOutput");},kind:'power'},
    {n:18,signal:'GND',function:'Ground',kind:'ground'},
    {n:19,signal:'VCC_3V3',function:'3.3 V',kind:'power'}
  ],
  routes:{
    UART3:{family:'serial',tx:null,rx:null,confirmed:false},
    UART4:{family:'serial',tx:8,rx:9,confirmed:true},
    UART6:{family:'serial',tx:10,rx:11,confirmed:true},
    I2C0:{family:'i2c',scl:12,sda:13,confirmed:true},
    I2C1:{family:'i2c',scl:14,sda:15,confirmed:true}
  }
};

// Magnetic power cards and the back-view model use the same P1-P5 numbering.
// The negative CAD axis places P1 on the leftmost visible contact in back view.
window.HUB_MAGNETIC_PIN_MAPS = [
  {
    connector:'CN1',get label(){return tr("cadports.magnetic1");},bus:'UART3',
    cadLayout:{pinAxis:[-1,0,0],pinPitch:2.54},
    pins:[
      {n:1,signal:'UART3_TXD',short:'TX',get function(){return tr("pinmap.uart3Transmit");},get diagramLabel(){return tr("serial.send");},kind:'uart'},
      {n:2,signal:'UART3_RXD',short:'RX',get function(){return tr("pinmap.uart3Receive");},get diagramLabel(){return tr("common.receive");},kind:'uart'},
      {n:3,signal:'MAG1_ID_ADC',short:'ID',get function(){return tr("pinmap.accessoryIdentificationAdc");},get diagramLabel(){return tr("pinmap.id");},kind:'analog'},
      {n:4,signal:'GND',short:'GND',get function(){return tr("pinmap.powerAndSignalGround");},get diagramLabel(){return tr("pinmap.ground");},kind:'ground'},
      {n:5,signal:'MAG1_3V3',short:'3V3',get function(){return tr("pinmap.switchable33VPower");},get diagramLabel(){return tr("cad.power");},kind:'power'}
    ]
  },
  {
    connector:'CN2',get label(){return tr("cadports.magnetic2");},bus:'I2C0',
    cadLayout:{pinAxis:[-1,0,0],pinPitch:2.54},
    pins:[
      {n:1,signal:'I2C0_SDA',short:'SDA',get function(){return tr("pinmap.i2c0Data");},get diagramLabel(){return tr("i2c.data");},kind:'i2c'},
      {n:2,signal:'I2C0_SCL',short:'SCL',get function(){return tr("pinmap.i2c0Clock");},get diagramLabel(){return tr("i2c.clock");},kind:'i2c'},
      {n:3,signal:'MAG2_ID_ADC',short:'ID',get function(){return tr("pinmap.accessoryIdentificationAdc");},get diagramLabel(){return tr("pinmap.id");},kind:'analog'},
      {n:4,signal:'GND',short:'GND',get function(){return tr("pinmap.powerAndSignalGround");},get diagramLabel(){return tr("pinmap.ground");},kind:'ground'},
      {n:5,signal:'MAG2_3V3',short:'3V3',get function(){return tr("pinmap.switchable33VPower");},get diagramLabel(){return tr("cad.power");},kind:'power'}
    ]
  },
  {
    connector:'CN3',get label(){return tr("cadports.magnetic3");},bus:'I2C1',
    cadLayout:{pinAxis:[-1,0,0],pinPitch:2.54},
    pins:[
      {n:1,signal:'I2C1_SDA',short:'SDA',get function(){return tr("pinmap.i2c1Data");},get diagramLabel(){return tr("i2c.data");},kind:'i2c'},
      {n:2,signal:'I2C1_SCL',short:'SCL',get function(){return tr("pinmap.i2c1Clock");},get diagramLabel(){return tr("i2c.clock");},kind:'i2c'},
      {n:3,signal:'MAG3_ID_ADC',short:'ID',get function(){return tr("pinmap.accessoryIdentificationAdc");},get diagramLabel(){return tr("pinmap.id");},kind:'analog'},
      {n:4,signal:'GND',short:'GND',get function(){return tr("pinmap.powerAndSignalGround");},get diagramLabel(){return tr("pinmap.ground");},kind:'ground'},
      {n:5,signal:'MAG3_3V3',short:'3V3',get function(){return tr("pinmap.switchable33VPower");},get diagramLabel(){return tr("cad.power");},kind:'power'}
    ]
  }
];
