/* Deterministic illustrative motion. The controller owns the clock and playback rate. */
(() => {
  const world = {
    A:[180,260,0], B:[278,220,0], C:[122,135,0], bowl:[330,330,0],
    decoy:[318,160,0], tray:[534,335,0], sink:[534,179,0], staging:[108,345,0],
    box:{width:88,depth:65,height:44}, hinge:[278,187.5,44],
    plateInitial:[286,213,49], plateStaged:[108,345,5],
    cupInitial:[278,220,8], cupPlaced:[534,335,10],
    robot:{base:[320,430,0],shoulder:[320,430,85],links:[190,225]},
    rest:[370,390,145], hold:[378,265,160], graspOffset:{plate:4,lid:5,cup:38}
  };
  const sourceMap=[0,3,4,5,6,7,8,9,10,11,12,13];
  const sourceDurations=[6500,8000,6500,8500,6500,7500,11000,9000,9000,8500,7000,10500,18000,9000];
  const durationHints=sourceMap.map(i=>sourceDurations[i]);
  const clone=v=>JSON.parse(JSON.stringify(v));
  const pose=p=>({x:p[0],y:p[1],z:p[2]});
  const clamp=n=>Math.max(0,Math.min(1,n));
  const ease=t=>t*t*(3-2*t);
  const mix=(a,b,t)=>a+(b-a)*t;
  const lidPose=angle=>{const r=angle*Math.PI/180;return {x:278,y:187.5+32.5*Math.cos(r),z:44+32.5*Math.sin(r)};};
  const lidGrip=angle=>{const p=lidPose(angle),r=angle*Math.PI/180;return [p.x,p.y-5*Math.sin(r),p.z+5*Math.cos(r)];};
  // At 100°, world +Z points through the lid. Leave/approach along its outer normal first.
  const lidPregrasp=angle=>{const p=lidGrip(angle),r=angle*Math.PI/180;return [p[0],p[1]-60*Math.sin(r),p[2]+60*Math.cos(r)];};
  const grip=(p,obj)=>[p[0],p[1],p[2]+world.graspOffset[obj]];
  const elevated=(p,z=150)=>[p[0],p[1],z];
  const initial={
    camera:{angle:0,zoom:1,focus:[320,250]},
    tool:{...pose(world.rest),gap:45,holding:null,pitch:0},
    objects:{plate:pose(world.plateInitial),lid:lidPose(0),cup:pose(world.cupInitial),lidAngle:0}
  };
  const programs=[];let state=clone(initial);
  function resolve(s){
    s.objects.lid=lidPose(s.objects.lidAngle);
    const held=s.tool.holding;
    if(held==='lid'){
      Object.assign(s.tool,pose(lidGrip(s.objects.lidAngle)));
      s.tool.pitch=s.objects.lidAngle;
    } else {
      if(held==='plate'||held==='cup')s.objects[held]={x:s.tool.x,y:s.tool.y,z:s.tool.z-world.graspOffset[held]};
    }
    return s;
  }
  function makeStep(parts){
    const segments=[];let weight=0;
    for(const part of parts){
      const from=clone(state),to=clone(state), spec=part.to||{};
      if(spec.pos)Object.assign(to.tool,pose(spec.pos));
      if(spec.gap!==undefined)to.tool.gap=spec.gap;
      if(spec.pitch!==undefined)to.tool.pitch=spec.pitch;
      if(spec.angle!==undefined)to.objects.lidAngle=spec.angle;
      if(spec.camera)to.camera={...to.camera,...clone(spec.camera)};
      resolve(to);
      if(Object.prototype.hasOwnProperty.call(spec,'holding'))to.tool.holding=spec.holding;
      resolve(to);
      segments.push({...part,from,to,start:weight,end:weight+(part.w||1)});
      weight+=(part.w||1);state=to;
    }
    // A block owns all of its scene segments. Move the code focus only once
    // that block has finished; hold the completed scene while the focus moves.
    const blockCount=segments.filter((s,i)=>!i||s.codeLines.join(',')!==segments[i-1].codeLines.join(',')).length;
    const focusFraction=Math.min(500/sourceDurations[programs.length],.35/blockCount);
    // Spend focus time inside the original step budget, not in an extra wait.
    // The controller's duration, 2× default speed and equal-width progress nodes
    // are unchanged; only the internal scene segments run proportionally faster.
    const executionFraction=1-focusFraction*blockCount;
    const timeline=[];let cursor=0,previous=null;
    for(const segment of segments){
      if(!previous||segment.codeLines.join(',')!==previous.codeLines.join(',')){
        timeline.push({
          kind:'focus',label:segment.label,codeLines:segment.codeLines,
          from:clone(segment.from),to:clone(segment.from),
          focusFrom:previous?previous.codeLines:segment.codeLines,initial:!previous,
          heldOverlay:{kind:previous?previous.kind:segment.kind,amount:previous?1:0},
          start:cursor,end:cursor+focusFraction
        });
        cursor+=focusFraction;
      }
      const length=(segment.end-segment.start)/weight*executionFraction;
      timeline.push({...segment,start:cursor,end:cursor+length});
      cursor+=length;previous=segment;
    }
    timeline[timeline.length-1].end=1;
    programs.push(timeline);
  }
  const phase=(label,codeLines,kind,w=1,to)=>({label,codeLines,kind,w,to});
  const result=(label,codeLines,kind='result')=>({label,codeLines,kind,w:.9,ready:true});
  const capture=(label,codeLines,kind='capture',w=.7)=>({label,codeLines,kind,w,capture:true});
  const act=(label,codeLines,to,w=1)=>phase(label,codeLines,'motion',w,to);
  const rest=()=>({pos:world.rest,gap:45,pitch:0});
  makeStep([
    phase('Read the current RGB observation',[1,2,3,4],'rgb',.8),
    phase('Locate A, B and C',[5,6,7,8],'locate',1.2),
    phase('Segment the boxes and blue reference bowl',[9,10,11],'masks',1.4),
    result('Object masks are ready for the next turn',[11,12,13],'masks')
  ]);
  makeStep([
    phase('Reconstruct visible surface geometry',[2],'points',1.3),
    phase('Measure valid coverage for each candidate',[3,4,5],'coverage',1.2),
    phase('Inspect the unsupported region of B',[6,7],'low-coverage',1.1),
    result('B has insufficient support: acquire a new view',[8,9],'low-coverage')
  ]);
  makeStep([
    phase('Move the observation camera to the right',[2],'camera',2.5,{camera:{angle:0}}),
    capture('Capture a new RGB observation',[3,4],'new-view',.8),
    phase('Relocalize candidates in the new image',[5],'locate',.8),
    result('New observation available for reconstruction',[6,7],'new-view')
  ]);
  makeStep([
    phase('Segment each candidate in the current observation',[2,3,4],'masks',1),
    phase('Reconstruct and retain object point clouds',[5,6,7,8,9,10,11,12,13],'points',1.2),
    phase('Compare all three surface distances',[14,15,16,17,18,19],'distances',1.5),
    result('B is nearest in 3D; retain it as the target',[20,21,22,23],'ranked-distance')
  ]);
  makeStep([
    phase('Locate the target lid and blocking plate',[1,2,3],'obstruction',1.2),
    phase('Inspect the plate and box depths',[4,5,6,7,8,9],'depth-layers',1.3),
    result('Move the plate before attempting to open the lid',[10,11],'dependency')
  ]);
  makeStep([
    phase('Segment the visible empty tabletop',[1,2,3],'free-space',1.2),
    phase('Find a clear region that supports the full plate footprint',[4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19],'staging-search',1.4),
    result('Retain the placement point and the original plate relation',[20,21,22,23,24,25,26,27,28],'staging-point')
  ]);
  const plateGrip=grip(world.plateInitial,'plate'),stageGrip=grip(world.plateStaged,'plate');
  makeStep([
    act('Approach the plate with the gripper open',[2],{pos:elevated(plateGrip,140),gap:45},1),
    act('Lower the fingers to the plate rim',[2],{pos:plateGrip},.8),
    act('Close the fingers and secure the plate',[2],{gap:37,holding:'plate'},.65),
    act('Lift the attached plate clear of the lid',[2],{pos:elevated(plateGrip,140)},.9),
    act('Carry the plate above the clear staging area',[3],{pos:elevated(stageGrip,140)},1.45),
    act('Lower the plate onto the tabletop',[3],{pos:stageGrip},.85),
    act('Open the fingers and leave the plate supported',[3],{gap:45,holding:null},.6),
    act('Withdraw vertically from the placed plate',[3],{pos:elevated(stageGrip,140)},.7),
    act('Return the arm to its observation pose',[3],rest(),.85),
    capture('Capture the uncovered lid',[4,5,6],'new-view',.55),
    result('The plate is staged and the lid is accessible',[7,8,9],'plate-staged')
  ]);
  makeStep([
    act('Approach the exposed lid handle',[1],{pos:elevated(lidGrip(0),150),gap:45},1),
    act('Descend to the handle',[1],{pos:lidGrip(0)},.8),
    act('Close around the handle',[1],{gap:14,holding:'lid'},.65),
    act('Rotate the lid about its rear hinge',[1],{angle:100},2),
    act('Release the lid at its open stop',[1],{gap:45,holding:null},.6),
    act('Withdraw along the open lid normal with the wrist aligned',[1],{pos:lidPregrasp(100),pitch:100},.55),
    act('Lift outside the lid sweep before changing wrist angle',[1],{pos:elevated(lidPregrasp(100),155)},.55),
    act('Straighten the wrist only after clearing the lid',[1],{pitch:0},.4),
    act('Retreat to keep the new view unobstructed',[1],rest(),.8),
    capture('Capture the newly exposed box interior',[2,3,4],'new-view',.65),
    result('Reconstruct the interior and reveal both red-cup candidates',[5,6,7,8],'cup-candidates')
  ]);
  makeStep([
    phase('Segment the visible cavity of B',[1,2],'cavity',1),
    phase('Measure each cup relative to the cavity depth',[3,4,5,6,7,8,9,10],'cup-depth',1.5),
    phase('Plot the relative depths in the current scene',[11,12,13],'cup-depth-chart',1.2),
    result('R1 is inside B; R2 is behind it',[14,15],'cup-selected')
  ]);
  const cupGrip=grip(world.cupInitial,'cup');
  makeStep([
    act('Approach R1 with the open fingers inside the cavity width',[2,3],{pos:elevated(cupGrip,160),gap:27},1.1),
    act('Lower the open fingers to the cup rim, above its handle',[3],{pos:cupGrip},1),
    act('Pinch the cup rim while keeping clear of the handle',[3],{gap:18,holding:'cup'},.7),
    act('Lift R1 vertically out of the box',[3],{pos:elevated(cupGrip,160)},1.2),
    act('Move to a clear holding pose',[3],{pos:world.hold},1.3),
    capture('Re-observe B while maintaining the grasp',[4,5,6],'new-view',.7),
    result('R1 is held; the distractor remains behind B',[7,8,9],'cup-held')
  ]);
  makeStep([
    phase('Aim the camera at the sink and tray',[1],'camera',1.4,{camera:{zoom:1.07,focus:[350,245]}}),
    capture('Acquire the destination observation',[2,3,4],'new-view',.65),
    phase('Inspect tray boundaries and possible occupants',[5,6,7,8,9],'tray-clearance',1.5),
    result('The tray is clear; the cup remains in the gripper',[9],'tray-empty')
  ]);
  const placedGrip=grip(world.cupPlaced,'cup');
  makeStep([
    act('Carry the held cup above the tray',[1],{pos:elevated(placedGrip,160)},1.8),
    act('Lower the cup until the tray supports its base',[1],{pos:placedGrip},1.3),
    act('Release the cup only after contact with the tray',[1],{gap:45,holding:null},.7),
    act('Withdraw vertically without moving the cup',[1],{pos:elevated(placedGrip,160)},.9),
    act('Retreat to the observation pose',[1],rest(),1),
    capture('Capture the cup in its actual placed position',[2,3,4],'new-view',.65),
    phase('Check the cup–tray relation in the new RGB',[5,6,7,8,9,10],'cup-on-tray',.8),
    result('Store the placement check before restoring the scene',[9,10],'cup-placed')
  ]);
  makeStep([
    phase('Return the camera to the target box',[1],'camera',.8,{camera:{zoom:1,focus:[320,250]}}),
    act('Move above the outside of the open lid',[2],{pos:elevated(lidPregrasp(100),155),gap:45,pitch:0},.8),
    act('Align the wrist while clear of the lid',[2],{pitch:100},.4),
    act('Lower to the outside pregrasp position',[2],{pos:lidPregrasp(100)},.55),
    act('Approach the handle along the lid normal',[2],{pos:lidGrip(100)},.65),
    act('Grasp the open lid',[2],{gap:14,holding:'lid'},.45),
    act('Guide the lid down around its hinge',[2],{angle:0},1.5),
    act('Release the closed lid',[2],{gap:45,holding:null},.45),
    act('Withdraw from the closed lid',[2],{pos:elevated(lidGrip(0),150)},.7),
    capture('Verify the closed lid before replacing the plate',[3,4,5,6],'lid-closed',.8),
    act('Approach the staged plate with open fingers',[7],{pos:elevated(stageGrip,140)},1),
    act('Lower to the staged plate rim',[7],{pos:stageGrip},.7),
    act('Secure the staged plate',[7],{gap:37,holding:'plate'},.5),
    act('Lift the plate off the temporary surface',[7],{pos:elevated(stageGrip,140)},.8),
    act('Carry it back above the closed lid',[8],{pos:elevated(plateGrip,140)},1.6),
    act('Lower the plate onto its original support',[8],{pos:plateGrip},.8),
    act('Release the restored plate',[8],{gap:45,holding:null},.5),
    act('Withdraw vertically from the restored plate',[8],{pos:elevated(plateGrip,140)},.65),
    act('Park the arm clear of the final observation',[8],rest(),.9),
    capture('Capture the restored scene',[9,10,11],'new-view',.55),
    result('The lid is closed and the plate relation is restored',[11,12],'scene-restored')
  ]);
  makeStep([
    capture('Acquire a fresh overview of the completed scene',[1,2,3,4],'new-view',.7),
    phase('Check the red cup on the destination tray',[5,6,7,8,9,10],'verify-cup',1.2),
    phase('Check the restored plate and retained lid observation',[5,6,7,8,9,10],'verify-restoration',1.2),
    phase('Combine all observed goal checks',[11,12,13,14,15],'verify-all',.8),
    result('Every observed goal check passes',[15],'complete')
  ]);
  function interpolate(a,b,t){
    const s=clone(a),v=ease(t);
    ['x','y','z','gap','pitch'].forEach(k=>s.tool[k]=mix(a.tool[k],b.tool[k],v));
    s.tool.holding=t>=1?b.tool.holding:a.tool.holding;
    ['angle','zoom'].forEach(k=>s.camera[k]=mix(a.camera[k],b.camera[k],v));
    s.camera.focus=a.camera.focus.map((n,i)=>mix(n,b.camera.focus[i],v));
    ['plate','cup','lid'].forEach(name=>['x','y','z'].forEach(k=>s.objects[name][k]=mix(a.objects[name][k],b.objects[name][k],v)));
    s.objects.lidAngle=mix(a.objects.lidAngle,b.objects.lidAngle,v);
    return resolve(s);
  }
  function sample(step,progress){
    step=Math.max(0,Math.min(sourceMap.length-1,Math.floor(Number(step)||0)));progress=clamp(Number(progress)||0);
    const sourceStep=sourceMap[step],program=programs[sourceStep];
    const segment=program.find(s=>progress<=s.end)||program[program.length-1];
    const local=clamp((progress-segment.start)/(segment.end-segment.start));
    const s=interpolate(segment.from,segment.to,local);
    const focusing=segment.kind==='focus';
    return {
      step,sourceStep,progress,phase:focusing?'focus':segment.kind==='motion'?'manipulation':segment.capture?'capture':segment.ready?'feedback':'perception',
      label:segment.label,codeLines:segment.codeLines,evidenceReady:Boolean(segment.ready),
      codeFocus:{fromLines:focusing?segment.focusFrom:segment.codeLines,toLines:segment.codeLines,progress:focusing?ease(local):1,initial:focusing&&segment.initial},
      segment:{start:segment.start,end:segment.end},
      camera:s.camera,tool:s.tool,objects:s.objects,
      overlay:{kind:focusing?segment.heldOverlay.kind:segment.kind,amount:focusing?segment.heldOverlay.amount:ease(local),progress:focusing?segment.start:progress},
      capture:segment.capture?Math.sin(Math.PI*local):0
    };
  }
  window.EviOpeningMotion={sample,durationHints,world,sourceMap};
})();
