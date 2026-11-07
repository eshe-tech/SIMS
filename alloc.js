const mysql = require('mysql2/promise');
(async()=>{
  const conn = await mysql.createConnection({host:'localhost',user:'root',password:'',database:'campus_portal'});
  const [[s]] = await conn.execute('SELECT id FROM students WHERE user_id=837');
  const studentId = s.id;
  const [[existingAlloc]] = await conn.execute('SELECT id FROM dorm_allocations WHERE student_id=?',[studentId]);
  if(existingAlloc){ console.log('already'); await conn.end(); return; }
  const [[bed]] = await conn.execute("SELECT b.id AS bed_id,b.bed_no,r.id AS room_id,r.room_no,blk.id AS block_id,blk.block_name FROM dorm_beds b JOIN dorm_rooms r ON r.id=b.room_id JOIN dorm_blocks blk ON blk.id=r.block_id WHERE b.status='free' ORDER BY blk.block_name,r.room_no,b.bed_no LIMIT 1");
  if(!bed){ console.log('no bed'); await conn.end(); return; }
  await conn.execute('INSERT INTO dorm_allocations (student_id,block_id,room_id,bed_id,allocated_by,allocated_at) VALUES(?,?,?,?,?,NOW())',[studentId,bed.block_id,bed.room_id,bed.bed_id,868]);
  await conn.execute("UPDATE dorm_beds SET status='occupied', student_id=? WHERE id=?",[studentId,bed.bed_id]);
  await conn.execute('UPDATE students SET dorm_block_id=?,dorm_room_id=?,dorm_bed_id=? WHERE id=?',[bed.block_id,bed.room_id,bed.bed_id,studentId]);
  console.log(JSON.stringify(bed));
  await conn.end();
})();
